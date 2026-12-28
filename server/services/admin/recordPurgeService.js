const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const Assignment = require('../../models/Assignment');
const User = require('../../models/User');
const { Subject, Paper } = require('../../models/MasterData');
const PaperApproval = require('../../models/PaperApproval');

/**
 * Free server disk space by deleting uploaded PDF files.
 * By default (deleteFilesOnly = true), keeps all Assignment and PaperApproval
 * records in MongoDB (marks, status, isAbsent) and clears filePath so the
 * backlog workflow accurately distinguishes passed vs failed/absent subjects.
 */
exports.purgeAssignmentRecords = async ({
  semester,
  collegeId,
  status,
  mode,
  search,
  resetEvaluators,
  retainBacklogCandidates = true,
  deleteFilesOnly = true
}) => {
  const query = {};
  if (status && status !== 'all') query.status = status;
  if (mode && mode !== 'all') query.mode = mode;

  if (collegeId && collegeId !== 'all' && collegeId !== 'undefined' && mongoose.Types.ObjectId.isValid(collegeId)) {
    const studentsInCollege = await User.find({ collegeId }).select('_id').lean();
    query.studentId = { $in: studentsInCollege.map(s => s._id) };
  }

  if (semester && semester !== 'all' && semester !== 'undefined') {
    const semSubjects = await Subject.find({ semester: String(semester) }).select('_id').lean();
    const semSubjectIds = semSubjects.map(s => s._id);
    const semStudents = await User.find({ currentSemester: String(semester) }).select('_id').lean();
    const semStudentIds = semStudents.map(s => s._id);

    const semConditions = [];
    if (semSubjectIds.length > 0) semConditions.push({ subjectId: { $in: semSubjectIds } });
    if (semStudentIds.length > 0) semConditions.push({ studentId: { $in: semStudentIds } });

    if (semConditions.length > 0) {
      if (query.studentId) {
        query.$and = [{ studentId: query.studentId }, { $or: semConditions }];
        delete query.studentId;
      } else {
        query.$or = semConditions;
      }
    }
  }

  // Find target assignments to delete or clean
  const targetAssignments = await Assignment.find(query)
    .select('_id filePath score isAbsent status maxMarks subjectId studentId')
    .populate('subjectId', 'subPassMarks maxMarks')
    .lean();

  const uploadsDir = path.resolve(__dirname, '../../uploads');
  let totalBytesFreed = 0;
  let deletedFilesCount = 0;

  if (targetAssignments.length === 0) {
    // If no database records matched (e.g. already purged), still clean orphaned PDF files on disk for general purge
    if ((!semester || semester === 'all') && (!collegeId || collegeId === 'all')) {
      try {
        if (fs.existsSync(uploadsDir)) {
          const diskFiles = fs.readdirSync(uploadsDir);
          for (const file of diskFiles) {
            if (file.toLowerCase().endsWith('.pdf')) {
              const fullPath = path.join(uploadsDir, file);
              try {
                if (fs.existsSync(fullPath)) {
                  const stats = fs.statSync(fullPath);
                  totalBytesFreed += stats.size || 0;
                  fs.unlinkSync(fullPath);
                  deletedFilesCount++;
                }
              } catch (e) {
                console.error(`Failed to delete orphaned PDF ${file}:`, e);
              }
            }
          }
        }
      } catch (dirErr) {
        console.error('Failed to clean uploads directory:', dirErr);
      }
    }

    const freedMB = (totalBytesFreed / (1024 * 1024)).toFixed(2);
    return {
      deletedCount: 0,
      deletedFilesCount,
      freedSpaceMB: Number(freedMB),
      message: deletedFilesCount > 0 
        ? `Cleaned ${deletedFilesCount} leftover PDF files from server disk (${freedMB} MB).`
        : 'No records found matching purge criteria.'
    };
  }

  // Unlink stored PDF files from filesystem for all target assignments
  for (const asg of targetAssignments) {
    if (asg.filePath) {
      try {
        const fileNameOnly = path.basename(asg.filePath);
        const possiblePaths = [
          path.resolve(uploadsDir, fileNameOnly),
          path.resolve(__dirname, '../..', asg.filePath.replace(/^\//, '')),
          path.resolve(process.cwd(), 'uploads', fileNameOnly),
          path.resolve(__dirname, '../../..', asg.filePath.replace(/^\//, ''))
        ];

        for (const fullDiskPath of possiblePaths) {
          if (fs.existsSync(fullDiskPath)) {
            const stats = fs.statSync(fullDiskPath);
            totalBytesFreed += stats.size || 0;
            fs.unlinkSync(fullDiskPath);
            deletedFilesCount++;
            break;
          }
        }
      } catch (err) {
        console.error(`Failed to delete disk file ${asg.filePath}:`, err);
      }
    }
  }

  // Also clean up any unlinked / orphaned PDF files in server/uploads when purging all records
  if ((!semester || semester === 'all') && (!collegeId || collegeId === 'all')) {
    try {
      if (fs.existsSync(uploadsDir)) {
        const diskFiles = fs.readdirSync(uploadsDir);
        for (const file of diskFiles) {
          if (file.toLowerCase().endsWith('.pdf')) {
            const fullPath = path.join(uploadsDir, file);
            try {
              if (fs.existsSync(fullPath)) {
                const stats = fs.statSync(fullPath);
                totalBytesFreed += stats.size || 0;
                fs.unlinkSync(fullPath);
                deletedFilesCount++;
              }
            } catch (err) {
              console.error(`Failed to delete orphaned PDF ${file}:`, err);
            }
          }
        }
      }
    } catch (dirErr) {
      console.error('Failed to clean uploads directory:', dirErr);
    }
  }

  let deletedCount = 0;
  let retainedRecordsCount = 0;
  let retainedBacklogCount = 0;

  if (deleteFilesOnly) {
    // Keep ALL Assignment records (passed, failed, absent, marks, status) intact for history & backlog accuracy;
    // only clear filePath because the uploaded PDF files have been removed from disk.
    const allIds = targetAssignments.map(asg => asg._id);
    if (allIds.length > 0) {
      await Assignment.updateMany(
        { _id: { $in: allIds } },
        { $set: { filePath: null } }
      );
    }
    retainedRecordsCount = allIds.length;
    retainedBacklogCount = targetAssignments.filter(asg => {
      const passMark = asg.subjectId?.subPassMarks != null
        ? asg.subjectId.subPassMarks
        : ((asg.maxMarks || asg.subjectId?.maxMarks || 100) * 0.4);
      const isPassed = asg.status === 'Evaluated' && !asg.isAbsent && asg.score != null && asg.score >= passMark;
      return !isPassed;
    }).length;
  } else {
    const passedAssignmentIds = [];
    const backlogCandidateIds = [];

    for (const asg of targetAssignments) {
      const passMark = asg.subjectId?.subPassMarks != null
        ? asg.subjectId.subPassMarks
        : ((asg.maxMarks || asg.subjectId?.maxMarks || 100) * 0.4);

      const isPassed = asg.status === 'Evaluated' && !asg.isAbsent && asg.score != null && asg.score >= passMark;

      if (retainBacklogCandidates && !isPassed) {
        backlogCandidateIds.push(asg._id);
      } else {
        passedAssignmentIds.push(asg._id);
      }
    }

    // Completely remove passed records from MongoDB
    if (passedAssignmentIds.length > 0) {
      const deleteResult = await Assignment.deleteMany({ _id: { $in: passedAssignmentIds } });
      deletedCount = deleteResult.deletedCount || passedAssignmentIds.length;
    }

    // For backlog candidates: clear filePath so disk storage is freed, but keep evaluation history
    if (backlogCandidateIds.length > 0) {
      await Assignment.updateMany(
        { _id: { $in: backlogCandidateIds } },
        { $set: { filePath: null } }
      );
    }
    retainedBacklogCount = backlogCandidateIds.length;
    retainedRecordsCount = backlogCandidateIds.length;

    // Clean up associated PaperApprovals only when deleting DB records
    try {
      const paperApprovalQuery = {};
      if (semester && semester !== 'all' && semester !== 'undefined') {
        const semPapers = await Paper.find({ semester: String(semester) }).select('_id').lean();
        if (semPapers.length > 0) {
          paperApprovalQuery.paperId = { $in: semPapers.map(p => p._id) };
        }
      }
      await PaperApproval.deleteMany(paperApprovalQuery);
    } catch (paErr) {
      console.error('Error cleaning up PaperApprovals during purge:', paErr);
    }
  }

  // If requested, reset evaluator subject allocations for fresh semester start
  let evaluatorsReset = false;
  if (resetEvaluators) {
    try {
      await User.updateMany(
        { role: 'EVALUATOR' },
        { $set: { subjects: [], groupSubjects: [] } }
      );
      evaluatorsReset = true;
    } catch (evalErr) {
      console.error('Error resetting evaluator allocations during purge:', evalErr);
    }
  }

  const freedSpaceMB = (totalBytesFreed / (1024 * 1024)).toFixed(2);

  return {
    deletedCount,
    retainedRecordsCount,
    retainedBacklogCount,
    deletedFilesCount,
    freedSpaceMB: Number(freedSpaceMB),
    evaluatorsReset,
    message: deleteFilesOnly
      ? `Deleted ${deletedFilesCount} uploaded PDF file(s) and reclaimed ${freedSpaceMB} MB disk space. All ${retainedRecordsCount} database record(s) (including ${retainedBacklogCount} failed/absent backlog records) were kept safely.`
      : retainBacklogCandidates
        ? `Successfully purged ${deletedCount} passed records (${retainedBacklogCount} backlog candidates retained) and reclaimed ${freedSpaceMB} MB disk space.`
        : `Successfully purged all ${deletedCount} records and reclaimed ${freedSpaceMB} MB disk space.`
  };
};
