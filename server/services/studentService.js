const Assignment = require('../models/Assignment');
const User = require('../models/User');
const fs = require('fs');
const pdfParse = require('pdf-parse');
const stringSimilarity = require('string-similarity');
const AppError = require('../utils/AppError');
const { isSameSemester } = require('../utils/semesterHelper');

exports.getMyAssignments = async (user) => {
  const studentId = user._id;

  const assignments = await Assignment.find({ studentId })
    .populate({
      path: 'studentId',
      select: 'fullName regdNo currentSemester',
      populate: [
        { path: 'collegeId', select: 'collegeName' },
        { path: 'courseId', select: 'courseName' },
        { path: 'groupId', select: 'groupName' }
      ]
    })
    .populate('subjectId')
    .lean();

  const activeSemester = user.currentSemester || '';
  const filtered = assignments.filter(assignment => {
    const subSemester = assignment.subjectId?.semester || '';

    if (isSameSemester(subSemester, activeSemester)) {
      return true;
    }
    
    if (assignment.mode === 'Supply') {
      if (assignment.status !== 'Evaluated') return true;
      const isZero = assignment.score === 0 || assignment.score === '0' || assignment.score === null || !assignment.filePath || assignment.isAbsent;
      if (isZero && assignment.deadline) {
        const d = new Date(assignment.deadline);
        d.setHours(23, 59, 59, 999);
        if (new Date() <= d) return true;
      }
    }
    
    return false;
  });

  return filtered;
};

exports.submitAssignment = async ({ assignmentId, file, user, note, extractedText: clientExtractedText, qrData }) => {
  if (!file) {
    throw new AppError('No file uploaded', 400);
  }

  const fileUrl = `/uploads/${file.filename || file.originalname}`;

  const assignment = await Assignment.findOne({ _id: assignmentId, studentId: user._id }).populate('subjectId');
  if (!assignment) {
    if (fs.existsSync(file.path)) fs.unlinkSync(file.path);
    throw new AppError('Assignment not found', 404);
  }

  const isGroupSubject = !!assignment.groupSubjectName;
  const semester = String(assignment.subjectId?.semester || '');
  const subCodeUpper = String(assignment.subjectId?.subCode || '').trim().toUpperCase();
  const isLegalLargeRecord =
    String(assignment.subjectId?.pageSize || '').trim().toUpperCase() === 'LEGAL' ||
    (assignment.pagesRequired && assignment.pagesRequired >= 100) ||
    subCodeUpper.includes('32A') ||
    subCodeUpper.includes('32B');
  const isEligibleFor5MB = isGroupSubject || (assignment.pagesRequired && assignment.pagesRequired >= 25) || semester.includes('2') || semester.includes('3') || semester.includes('4');

  const maxLimitMB = isLegalLargeRecord ? 25 : (isEligibleFor5MB ? 5 : 3);
  const MAX_SIZE = maxLimitMB * 1024 * 1024;

  if (file.size > MAX_SIZE) {
    if (fs.existsSync(file.path)) fs.unlinkSync(file.path);
    throw new AppError(`File size exceeds the limit. Max ${maxLimitMB}MB allowed for this record.`, 400);
  }

  const isZeroMarksOrNoFile = assignment.score === 0 || assignment.score === '0' || assignment.score === null || assignment.score === undefined || !assignment.filePath || assignment.isAbsent;
  const isDeadlineValid = (() => {
    if (!assignment.deadline) return true;
    const d = new Date(assignment.deadline);
    d.setHours(23, 59, 59, 999);
    return new Date() <= d;
  })();

  if (assignment.status === 'Evaluated' && !assignment.isAbsent && !(isZeroMarksOrNoFile && isDeadlineValid)) {
    if (fs.existsSync(file.path)) fs.unlinkSync(file.path);
    throw new AppError('Evaluation has already completed. You cannot change this record.', 400);
  }

  if (assignment.deadline) {
    const deadlineDate = new Date(assignment.deadline);
    deadlineDate.setHours(23, 59, 59, 999);
    if (new Date() > deadlineDate) {
      if (fs.existsSync(file.path)) fs.unlinkSync(file.path);
      throw new AppError('The submission deadline has passed. You can no longer upload records.', 400);
    }
  }

  try {
    const dataBuffer = fs.readFileSync(file.path);

    // Inspect Certificate Page 1 for digitally superimposed signature overlays or digital annotations
    const { inspectPdfSignatureLiveness } = require('../utils/pdfInspector');
    const inspectionResult = await inspectPdfSignatureLiveness(dataBuffer);
    if (inspectionResult.isDigitallySignedImageOverlay) {
      if (fs.existsSync(file.path)) fs.unlinkSync(file.path);
      throw new AppError(inspectionResult.reason || 'Digitally pasted signature image overlay detected on Certificate Page. Please scan and upload the physical paper record signed by your Principal.', 400);
    }

    // Major Check: Verify Student Roll Number and Subject Code via QR Code
    const { validateQrPayload } = require('../utils/qrPayloadValidator');
    const effectiveQr = qrData || clientExtractedText;
    const qrValidation = validateQrPayload(effectiveQr, {
      userRegdNo: user.regdNo,
      subCode: assignment.subjectId?.subCode,
      groupSubjectName: assignment.groupSubjectName,
      subName: assignment.subjectId?.subName
    });

    if (!qrValidation.valid) {
      if (fs.existsSync(file.path)) fs.unlinkSync(file.path);
      throw new AppError(qrValidation.message, 400);
    }
  } catch (parseError) {
    if (parseError.statusCode) throw parseError;
    console.error('PDF Parse Error:', parseError);
    if (fs.existsSync(file.path)) fs.unlinkSync(file.path);
    throw new AppError('Document Verification Failed: We could not process this file. Please ensure you are uploading a valid, standard PDF file and not a corrupted document.', 400);
  }

  assignment.status = 'Submitted';
  assignment.isAbsent = false;
  assignment.filePath = fileUrl;
  assignment.submittedAt = new Date();
  assignment.score = null;
  assignment.feedback = null;
  if (note) assignment.studentNote = note;
  
  const effectiveQr = qrData || clientExtractedText;
  assignment.extractedText = effectiveQr || 'QR_VERIFIED_SUCCESS';

  // Auto-routing to assigned evaluators
  if (!assignment.evaluatorId) {
    let evalQuery = { role: 'EVALUATOR' };
    if (assignment.groupSubjectName) {
      evalQuery.groupSubjects = assignment.groupSubjectName;
    } else if (assignment.subjectId) {
      evalQuery.subjects = assignment.subjectId._id || assignment.subjectId;
    }
    
    const assignedEvaluators = await User.find(evalQuery).select('_id');
    if (assignedEvaluators.length > 0) {
      // Pick random evaluator for basic load balancing
      const randomIdx = Math.floor(Math.random() * assignedEvaluators.length);
      assignment.evaluatorId = assignedEvaluators[randomIdx]._id;
    }
  }

  await assignment.save();

  return { message: 'Record verified and submitted successfully', assignment };
};
