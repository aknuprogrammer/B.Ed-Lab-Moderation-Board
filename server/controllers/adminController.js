const masterDataService = require('../services/admin/masterDataService');
const assignmentService = require('../services/admin/assignmentService');
const evaluatorAdminService = require('../services/admin/evaluatorAdminService');
const activityLogService = require('../services/admin/activityLogService');

// ── Master Data ────────────────────────────────────────────────────────────

exports.uploadMasterData = async (req, res) => {
  try {
    const result = await masterDataService.uploadMasterData({
      type: req.params.type,
      semester: req.body.semester,
      academicYear: req.body.academicYear,
      file: req.file
    });

    // We do fire-and-forget logging here to not block the request
    activityLogService.logActivity({
      userId: req.user._id,
      userRole: req.user.role,
      actionType: 'CREATE_MASTER_DATA',
      entityType: 'MasterData',
      details: { type: req.params.type, description: `Uploaded multiple ${req.params.type}s via Excel` }
    }).catch(err => console.error("Activity logging failed:", err));

    res.status(200).json(result);
  } catch (error) {
    const statusCode = error.statusCode || 500;
    res.status(statusCode).json({ message: error.message });
  }
};

exports.createRecord = async (req, res) => {
  try {
    const result = await masterDataService.createRecord(req.params.type, req.body);

    activityLogService.logActivity({
      userId: req.user._id,
      userRole: req.user.role,
      actionType: 'CREATE_MASTER_DATA',
      entityId: result.record?._id,
      entityType: 'MasterData',
      details: { type: req.params.type, ...req.body }
    });

    res.status(201).json(result);
  } catch (error) {
    const statusCode = error.statusCode || 500;
    res.status(statusCode).json({ message: error.message });
  }
};

exports.promoteStudents = async (req, res) => {
  try {
    const result = await masterDataService.promoteStudents(req.body);

    activityLogService.logActivity({
      userId: req.user._id,
      userRole: req.user.role,
      actionType: 'UPDATE_MASTER_DATA',
      entityType: 'MasterData',
      details: { type: 'students', description: `Promoted students from Semester ${req.body.currentSemester} to Semester ${req.body.promoteToSemester}` }
    }).catch(err => console.error("Activity logging failed:", err));

    res.status(200).json(result);
  } catch (error) {
    const statusCode = error.statusCode || 500;
    res.status(statusCode).json({ message: error.message });
  }
};

exports.updateRecord = async (req, res) => {
  try {
    const result = await masterDataService.updateRecord(req.params.type, req.params.id, req.body);

    const recordName = result.fullName || result.collegeName || result.subName || result.paperName || result.courseName || result.groupName || 'record';

    activityLogService.logActivity({
      userId: req.user._id,
      userRole: req.user.role,
      actionType: 'UPDATE_MASTER_DATA',
      entityId: req.params.id,
      entityType: 'MasterData',
      details: { type: req.params.type, description: `Updated ${req.params.type} ${recordName} - ${result.diffString}` }
    }).catch(err => console.error("Activity logging failed:", err));

    res.json(result);
  } catch (error) {
    const statusCode = error.statusCode || 500;
    res.status(statusCode).json({ message: error.message });
  }
};

exports.deleteRecord = async (req, res) => {
  try {
    const result = await masterDataService.deleteRecord(req.params.type, req.params.id);

    activityLogService.logActivity({
      userId: req.user._id,
      userRole: req.user.role,
      actionType: 'DELETE_MASTER_DATA',
      entityId: req.params.id,
      entityType: 'MasterData',
      details: { type: req.params.type, description: `Deleted ${req.params.type} record` }
    }).catch(err => console.error("Activity logging failed:", err));

    res.json(result);
  } catch (error) {
    const statusCode = error.statusCode || 500;
    res.status(statusCode).json({ message: error.message });
  }
};

exports.getStudents = async (req, res) => {
  try {
    const result = await masterDataService.getStudents();
    res.json(result);
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
};

exports.getSubjectMaps = async (req, res) => {
  try {
    const result = await masterDataService.getSubjectMaps();
    res.json(result);
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
};

exports.getSubjects = async (req, res) => {
  try {
    const result = await masterDataService.getSubjects();
    res.json(result);
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
};

exports.getEvaluators = async (req, res) => {
  try {
    const result = await masterDataService.getEvaluators();
    res.json(result);
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
};

exports.getPrincipals = async (req, res) => {
  try {
    const result = await masterDataService.getPrincipals();
    res.json(result);
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
};

exports.getColleges = async (req, res) => {
  try {
    const result = await masterDataService.getColleges();
    res.json(result);
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
};

exports.getGroups = async (req, res) => {
  try {
    const result = await masterDataService.getGroups();
    res.json(result);
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
};

exports.getCourses = async (req, res) => {
  try {
    const result = await masterDataService.getCourses();
    res.json(result);
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
};

exports.getPapers = async (req, res) => {
  try {
    const result = await masterDataService.getPapers();
    res.json(result);
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
};

exports.getSemesters = async (req, res) => {
  try {
    const result = await masterDataService.getSemesters();
    res.json(result);
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
};

exports.getUniqueGroupSubjects = async (req, res) => {
  try {
    const result = await masterDataService.getUniqueGroupSubjects();
    res.json(result);
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
};

// ── Evaluator Admin ─────────────────────────────────────────────────────────

exports.createEvaluator = async (req, res) => {
  try {
    const result = await evaluatorAdminService.createEvaluator(req.body);

    activityLogService.logActivity({
      userId: req.user._id,
      userRole: req.user.role,
      actionType: 'CREATE_MASTER_DATA',
      entityType: 'MasterData',
      details: { type: 'evaluators', description: `Created evaluator: ${req.body.fullName}` }
    }).catch(err => console.error("Activity logging failed:", err));

    res.status(201).json(result);
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
};

exports.assignSubjects = async (req, res) => {
  try {
    const result = await evaluatorAdminService.assignSubjects({
      ...req.body,
      createdBy: req.user._id
    });

    activityLogService.logActivity({
      userId: req.user._id,
      userRole: req.user.role,
      actionType: 'CREATE_ASSIGNMENT',
      entityType: 'Assignment',
      details: { description: `Assigned ${req.body.subjectIds?.length || 0} subjects to ${req.body.studentIds?.length || 0} students.` }
    }).catch(err => console.error("Activity logging failed:", err));

    res.status(200).json(result);
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
};

exports.extendEvaluatorDeadline = async (req, res) => {
  try {
    const result = await evaluatorAdminService.extendEvaluatorDeadline(req.body);

    activityLogService.logActivity({
      userId: req.user._id,
      userRole: req.user.role,
      actionType: 'EXTEND_DEADLINE',
      entityType: 'Assignment',
      details: { description: `Extended evaluation deadline for ${req.body.evaluatorIds?.length || 0} evaluator(s).` }
    }).catch(err => console.error("Activity logging failed:", err));

    res.status(200).json(result);
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
};

exports.getEvaluatorAssignmentsGrouped = async (req, res) => {
  try {
    const result = await evaluatorAdminService.getEvaluatorAssignmentsGrouped();
    res.status(200).json(result);
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
};

exports.resetEvaluation = async (req, res) => {
  try {
    const { assignmentId, submissionDeadline, suggestedMarksDeadline } = req.body;
    if (!assignmentId) return res.status(400).json({ message: 'Assignment ID is required' });

    const result = await evaluatorAdminService.resetEvaluation(assignmentId, submissionDeadline, suggestedMarksDeadline);
    
    activityLogService.logActivity({
      userId: req.user._id,
      userRole: req.user.role,
      actionType: 'UPDATE_EVALUATION',
      entityType: 'Assignment',
      details: { description: `Reset evaluation for assignment ${assignmentId} to allow student submission and set deadlines.` }
    }).catch(err => console.error("Activity logging failed:", err));

    res.status(200).json(result);
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
};

exports.bulkResetEvaluation = async (req, res) => {
  try {
    const { assignmentIds, submissionDeadline, suggestedMarksDeadline } = req.body;
    if (!assignmentIds || !Array.isArray(assignmentIds)) {
      return res.status(400).json({ message: 'Valid assignment IDs array is required' });
    }

    const result = await evaluatorAdminService.bulkResetEvaluation(assignmentIds, submissionDeadline, suggestedMarksDeadline);
    
    activityLogService.logActivity({
      userId: req.user._id,
      userRole: req.user.role,
      actionType: 'UPDATE_EVALUATION',
      entityType: 'Assignment',
      details: { description: `Bulk reset evaluation for ${assignmentIds.length} assignments to allow student submission and set deadlines.` }
    }).catch(err => console.error("Activity logging failed:", err));

    res.status(200).json(result);
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
};

exports.assignToEvaluator = async (req, res) => {
  try {
    const result = await evaluatorAdminService.assignToEvaluator(req.body);

    activityLogService.logActivity({
      userId: req.user._id,
      userRole: req.user.role,
      actionType: 'ALLOCATE_EVALUATOR',
      entityType: 'Assignment',
      details: { description: `Allocated assignments to evaluator: ${req.body.evaluatorId}` }
    }).catch(err => console.error("Activity logging failed:", err));

    res.status(200).json(result);
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
};

exports.assignSubjectsToEvaluator = async (req, res) => {
  try {
    const result = await evaluatorAdminService.assignSubjectsToEvaluator(req.params.id, req.body);

    activityLogService.logActivity({
      userId: req.user._id,
      userRole: req.user.role,
      actionType: 'ALLOCATE_EVALUATOR',
      details: { description: `Assigned subjects to evaluator: ${req.params.id} - ${result.diffString}` }
    }).catch(err => console.error("Activity logging failed:", err));

    res.json(result);
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
};

exports.reallocateEvaluator = async (req, res) => {
  try {
    const result = await evaluatorAdminService.reallocateEvaluator(req.body);

    const assignment = result.assignment || {};
    const subjectName = assignment.subjectId?.subName || assignment.groupSubjectName || req.body.assignmentId;

    activityLogService.logActivity({
      userId: req.user._id,
      userRole: req.user.role,
      actionType: req.body.newEvaluatorId ? 'REALLOCATE_EVALUATOR' : 'EXTEND_DEADLINE',
      entityId: req.body.assignmentId,
      entityType: 'Assignment',
      details: {
        ...req.body,
        description: req.body.newEvaluatorId
          ? `Reallocated assignment (${subjectName}) - ${result.diffString}`
          : `Extended deadline for assignment (${subjectName}) - ${result.diffString}`
      }
    }).catch(err => console.error("Activity logging failed:", err));

    res.json(result);
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
};

exports.getSubjectAllocationStats = async (req, res) => {
  try {
    const result = await evaluatorAdminService.getSubjectAllocationStats(req.query);
    res.json(result);
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
};

exports.getSubjectsWithSubmissions = async (req, res) => {
  try {
    const result = await evaluatorAdminService.getSubjectsWithSubmissions(req.query.mode);
    res.json(result);
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
};

exports.allocateSubjectBulk = async (req, res) => {
  try {
    const result = await evaluatorAdminService.allocateSubjectBulk(req.body);

    activityLogService.logActivity({
      userId: req.user._id,
      userRole: req.user.role,
      actionType: 'ALLOCATE_EVALUATOR',
      details: { ...req.body, countAllocated: result.count, description: result.diffString }
    }).catch(err => console.error("Activity logging failed:", err));

    res.json(result);
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
};

// ── Assignments ──────────────────────────────────────────────────────────────

exports.getAssignmentFilters = async (req, res) => {
  try {
    const result = await assignmentService.getAssignmentFilters();
    res.json(result);
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
};

exports.getAssignmentData = async (req, res) => {
  try {
    const result = await assignmentService.getAssignmentData(req.query);
    res.json(result);
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
};

exports.getAssignments = async (req, res) => {
  try {
    const result = await assignmentService.getAssignments();
    if (result && result.length > 0) {
      console.log('Sending assignments, first record filePath:', result[0].filePath);
      const withFilePath = result.filter(r => r.filePath).length;
      console.log(`Total assignments: ${result.length}, with filePath: ${withFilePath}`);
    }
    res.json(result);
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
};

exports.getEvaluationReport = async (req, res) => {
  try {
    const evaluationReportService = require('../services/admin/evaluationReportService');
    const report = await evaluationReportService.getEvaluationReport(req.query);
    res.json(report);
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
};

exports.downloadBulkRecordsZip = async (req, res) => {
  try {
    const origin = req.headers.origin || 'https://educationmod.aknu.edu.in';
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    const bulkDownloadService = require('../services/bulkDownloadService');
    await bulkDownloadService.streamBulkRecordsZip(req.query, res, req);
  } catch (error) {
    console.error('Bulk zip error:', error);
    if (!res.headersSent) {
      res.status(500).json({ message: 'Failed to generate bulk zip file.' });
    }
  }
};

exports.purgeAssignmentRecords = async (req, res) => {
  try {
    const recordPurgeService = require('../services/admin/recordPurgeService');
    const activityLogService = require('../services/admin/activityLogService');
    const result = await recordPurgeService.purgeAssignmentRecords(req.body);

    activityLogService.logActivity({
      userId: req.user._id,
      userRole: req.user.role,
      actionType: 'PURGE_RECORDS',
      details: { description: `Deleted ${result.deletedFilesCount || 0} PDF file(s) (${result.deletedCount || 0} DB records removed, ${result.retainedRecordsCount || 0} retained), freeing ${result.freedSpaceMB} MB storage.` }
    }).catch(err => console.error("Activity logging failed:", err));

    res.json({ success: true, ...result });
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
};

exports.getPaperGrades = async (req, res) => {
  try {
    const studentId = req.params.studentId || req.user?._id;
    const result = await assignmentService.getPaperGrades(studentId);
    res.json(result);
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
};

exports.getBacklogCandidates = async (req, res) => {
  try {
    const result = await assignmentService.getBacklogCandidates();
    res.json(result);
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
};

exports.bulkAssignBacklogs = async (req, res) => {
  try {
    const result = await assignmentService.bulkAssignBacklogs({
      ...req.body,
      createdBy: req.user ? req.user._id : null
    });

    if (req.user) {
      activityLogService.logActivity({
        userId: req.user._id,
        userRole: req.user.role,
        actionType: 'CREATE_ASSIGNMENT',
        entityType: 'Assignment',
        details: { description: `Assigned backlogs to students` }
      }).catch(err => console.error("Activity logging failed:", err));
    }

    res.json(result);
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
};

exports.getSessionLogs = async (req, res) => {
  try {
    const SessionLog = require('../models/SessionLog');
    const logs = await SessionLog.find()
      .populate({
        path: 'userId',
        select: 'fullName role email regdNo collegeId',
        populate: { path: 'collegeId', select: 'collegeName collegeCode' }
      })
      .sort({ loginTime: -1 })
      .lean();
    res.json(logs);
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
};

exports.getSessionLogSummary = async (req, res) => {
  try {
    const SessionLog = require('../models/SessionLog');

    const summary = await SessionLog.aggregate([
      {
        $group: {
          _id: "$userId",
          totalLogins: { $sum: 1 },
          totalDurationSeconds: { $sum: { $ifNull: ["$durationSeconds", 0] } },
          lastLoginTime: { $max: "$loginTime" }
        }
      }
    ]);

    const User = require('../models/User');
    const populatedSummary = await User.populate(summary, {
      path: '_id',
      select: 'fullName role email regdNo collegeId',
      populate: { path: 'collegeId', select: 'collegeName collegeCode' }
    });

    res.json(populatedSummary);
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
};

exports.updateCollegePasswords = async (req, res) => {
  try {
    const User = require('../models/User');
    const bcrypt = require('bcryptjs');

    // Default logic: set to 'password123' if no password is provided in body, or what's in req.body.password
    const newPassword = req.body.password || 'password123';
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(newPassword, salt);

    const result = await User.updateMany(
      { role: 'PRINCIPAL' },
      {
        $set: {
          password: hashedPassword,
          isSetupComplete: false
        }
      }
    );

    activityLogService.logActivity({
      userId: req.user._id,
      userRole: req.user.role,
      actionType: 'UPDATE_MASTER_DATA',
      entityType: 'User',
      details: { description: `Reset all college passwords to a default.` }
    }).catch(err => console.error("Activity logging failed:", err));

    res.json({ message: `Successfully updated passwords for ${result.modifiedCount} colleges.` });
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
};

exports.getPaperApprovals = async (req, res) => {
  try {
    const PaperApproval = require('../models/PaperApproval');
    const approvals = await PaperApproval.find({ approvalStatus: 'APPROVED' }).lean();
    res.json(approvals);
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
};

exports.bulkUpdateAssignmentDeadlines = async (req, res) => {
  try {
    const { assignmentIds, deadline, suggestedMarksDeadline, valuationDeadline } = req.body;
    if (!assignmentIds || !Array.isArray(assignmentIds) || assignmentIds.length === 0) {
      return res.status(400).json({ message: 'Assignment IDs must be a non-empty array.' });
    }
    if (deadline === undefined && suggestedMarksDeadline === undefined && valuationDeadline === undefined) {
      return res.status(400).json({ message: 'At least one deadline field must be provided for update.' });
    }

    const result = await masterDataService.bulkUpdateAssignmentDeadlines({
      assignmentIds,
      deadline,
      suggestedMarksDeadline,
      valuationDeadline
    });

    activityLogService.logActivity({
      userId: req.user._id,
      userRole: req.user.role,
      actionType: 'EXTEND_DEADLINE',
      details: {
        type: 'assignments',
        description: `Bulk updated deadlines for ${assignmentIds.length} assignments`
      }
    }).catch(err => console.error("Activity logging failed:", err));

    res.json(result);
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
};

exports.revertMissedDeadlines = async (req, res) => {
  try {
    const { newDeadline, collegeId, semester } = req.body;
    const result = await masterDataService.revertMissedDeadlines({
      newDeadline,
      collegeId,
      semester
    });

    activityLogService.logActivity({
      userId: req.user._id,
      userRole: req.user.role,
      actionType: 'EXTEND_DEADLINE',
      details: {
        type: 'assignments',
        description: `Restored ${result.modifiedCount} auto-absent assignments back to Pending`
      }
    }).catch(err => console.error("Activity logging failed:", err));

    res.json(result);
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
};

exports.getDashboardStats = async (req, res) => {
  try {
    const { collegeId, semester } = req.query;
    const result = await masterDataService.getDashboardStats(collegeId, semester);
    res.json(result);
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
};

exports.resetStudentRegistration = async (req, res) => {
  try {
    const result = await masterDataService.resetStudentRegistration(req.params.id);

    activityLogService.logActivity({
      userId: req.user._id,
      userRole: req.user.role,
      actionType: 'UPDATE_MASTER_DATA',
      entityId: req.params.id,
      entityType: 'User',
      details: { description: `Reset face registration setup for student ID: ${req.params.id}` }
    }).catch(err => console.error("Activity logging failed:", err));

    res.status(200).json(result);
  } catch (error) {
    const statusCode = error.statusCode || 500;
    res.status(statusCode).json({ message: error.message });
  }
};

exports.resetPrincipalRegistration = async (req, res) => {
  try {
    const result = await masterDataService.resetPrincipalRegistration(req.params.id);

    activityLogService.logActivity({
      userId: req.user._id,
      userRole: req.user.role,
      actionType: 'UPDATE_MASTER_DATA',
      entityId: req.params.id,
      entityType: 'User',
      details: { description: `Reset face registration setup for principal ID: ${req.params.id}` }
    }).catch(err => console.error("Activity logging failed:", err));

    res.status(200).json(result);
  } catch (error) {
    const statusCode = error.statusCode || 500;
    res.status(statusCode).json({ message: error.message });
  }
};

exports.getMissingSuggestedMarksDetails = async (req, res) => {
  try {
    const { collegeId } = req.params;
    const { semester } = req.query;
    if (!collegeId) {
      return res.status(400).json({ message: 'College ID is required.' });
    }
    const result = await masterDataService.getMissingSuggestedMarksDetails(collegeId, semester);
    res.json(result);
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
};

exports.getPendingSubmissionsDetails = async (req, res) => {
  try {
    const { collegeId } = req.params;
    const { semester } = req.query;
    if (!collegeId) {
      return res.status(400).json({ message: 'College ID is required.' });
    }
    const result = await masterDataService.getPendingSubmissionsDetails(collegeId, semester);
    res.json(result);
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
};

exports.resetAllAllocations = async (req, res) => {
  try {
    const result = await evaluatorAdminService.resetAllAllocations();
    res.status(200).json(result);
  } catch (error) {
    const statusCode = error.statusCode || 500;
    res.status(statusCode).json({ message: error.message });
  }
};

exports.manageSubjectAllocation = async (req, res) => {
  try {
    const result = await evaluatorAdminService.manageSubjectAllocation(req.body);

    const action = (req.body.action || req.body.actionType || '').toUpperCase();
    activityLogService.logActivity({
      userId: req.user._id,
      userRole: req.user.role,
      actionType: action === 'UNASSIGN' ? 'UNASSIGN_EVALUATOR' : 'TRANSFER_EVALUATOR',
      details: {
        ...req.body,
        description: result.message,
        modifiedCount: result.modifiedCount
      }
    }).catch(err => console.error("Activity logging failed:", err));

    res.status(200).json(result);
  } catch (error) {
    const statusCode = error.statusCode || 500;
    res.status(statusCode).json({ message: error.message });
  }
};


exports.impersonateUser = async (req, res) => {
  try {
    const jwt = require('jsonwebtoken');
    const User = require('../models/User');
    const targetUser = await User.findById(req.params.userId).select('-password');
    if (!targetUser) {
      return res.status(404).json({ message: 'User not found.' });
    }
    if (String(targetUser._id) === String(req.user._id)) {
      return res.status(400).json({ message: 'You are already logged in as this user.' });
    }
    const allowedRoles = ['STUDENT', 'PRINCIPAL', 'EVALUATOR', 'BOS'];
    if (!allowedRoles.includes(targetUser.role)) {
      return res.status(403).json({ message: `Impersonation is not allowed for role ${targetUser.role}.` });
    }

    const token = jwt.sign(
      {
        id: targetUser._id,
        role: targetUser.role,
        impersonatedBy: req.user._id
      },
      process.env.JWT_SECRET || 'secret123',
      { expiresIn: '2h' }
    );

    activityLogService.logActivity({
      userId: req.user._id,
      userRole: req.user.role,
      actionType: 'OTHER',
      entityId: targetUser._id,
      entityType: 'User',
      details: {
        event: 'ADMIN_IMPERSONATE',
        targetRole: targetUser.role,
        targetRegdNo: targetUser.regdNo,
        description: `Admin viewed portal as ${targetUser.fullName || targetUser.regdNo} (${targetUser.role})`
      }
    }).catch(err => console.error('Activity logging failed:', err));

    res.json({
      _id: targetUser._id,
      regdNo: targetUser.regdNo,
      fullName: targetUser.fullName,
      role: targetUser.role,
      currentSemester: targetUser.currentSemester,
      token,
      impersonated: true
    });
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
};
