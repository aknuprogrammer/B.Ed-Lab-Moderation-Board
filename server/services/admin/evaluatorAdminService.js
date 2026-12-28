const User = require('../../models/User');
const Assignment = require('../../models/Assignment');
const { Subject, Course } = require('../../models/MasterData');
const emailService = require('../emailService');
const AppError = require('../../utils/AppError');
const bcrypt = require('bcryptjs');
const { resolvePedagogyIndex, getStudentPedagogyName } = require('../../utils/pedagogyHelper');


const getSemLevel = (sem) => {
  if (!sem) return 1;
  const s = String(sem).trim().toUpperCase();
  if (s === '1-1' || s === '1' || s === 'I' || s.includes('SEM 1') || s.includes('SEMESTER 1') || s.includes('SEMESTER I')) return 1;
  if (s === '1-2' || s === '2' || s === 'II' || s.includes('SEM 2') || s.includes('SEMESTER 2') || s.includes('SEMESTER II')) return 2;
  if (s === '2-1' || s === '3' || s === 'III' || s.includes('SEM 3') || s.includes('SEMESTER 3') || s.includes('SEMESTER III')) return 3;
  if (s === '2-2' || s === '4' || s === 'IV' || s.includes('SEM 4') || s.includes('SEMESTER 4') || s.includes('SEMESTER IV')) return 4;
  const num = parseInt(s, 10);
  return isNaN(num) ? 1 : num;
};

exports.createEvaluator = async ({ fullName, email, password }) => {
  const existing = await User.findOne({ regdNo: email });
  if (existing) throw new AppError('Evaluator already exists', 400);

  const evaluator = await User.create({
    fullName,
    regdNo: email,
    password,
    plainPassword: password,
    role: 'EVALUATOR',
    isSetupComplete: true
  });
  return { message: 'Evaluator created successfully', evaluator };
};

exports.assignSubjects = async ({ studentIds, subjectIds, pagesRequired, academicYear, deadline, suggestedMarksDeadline, mode, createdBy }) => {
  if (!suggestedMarksDeadline) {
    throw new AppError('Suggested Marks Deadline is required.', 400);
  }
  const students = await User.find({ _id: { $in: studentIds } }).populate('groupId');

  const isBacklog = mode === 'Supply';

  // We will cache populated course subjects to avoid redundant DB queries
  const courseSubjectsCache = {};

  const getCourseSubjects = async (courseId) => {
    const courseIdStr = courseId.toString();
    if (courseSubjectsCache[courseIdStr]) {
      return courseSubjectsCache[courseIdStr];
    }
    const course = await Course.findById(courseId).populate('subjects');
    const courseSubs = course ? (course.subjects || []) : [];
    courseSubjectsCache[courseIdStr] = courseSubs;
    return courseSubs;
  };

  const studentAllocations = {};

  for (const student of students) {
    if (!student.courseId || !student.currentSemester) {
      continue;
    }

    let targetSubjects = [];
    if (subjectIds && subjectIds.length > 0) {
      targetSubjects = await Subject.find({ _id: { $in: subjectIds } });
    } else {
      // Auto-resolve subjects for this student's course and semester
      const allCourseSubs = await getCourseSubjects(student.courseId);
      if (allCourseSubs && allCourseSubs.length > 0) {
        targetSubjects = allCourseSubs.filter(s => String(s.semester) === String(student.currentSemester));
      }

      // Fallback: If no subjects are formally linked to the Course document,
      // resolve all subjects belonging to the student's current semester.
      if (targetSubjects.length === 0) {
        targetSubjects = await Subject.find({ semester: student.currentSemester });
      }
    }

    if (targetSubjects.length === 0) {
      continue;
    }

    // Resolve choice subjects index mapping for these subjects
    const semesters = [...new Set(targetSubjects.map(s => s.semester).filter(Boolean))];
    const allChoiceSubjects = await Subject.find({
      semester: { $in: semesters },
      studentChoice: { $in: ['C', 'c'] }
    }).lean();
    allChoiceSubjects.sort((a, b) => a.subCode.localeCompare(b.subCode));

    const choiceIndexMap = {};
    allChoiceSubjects.forEach((sub, index) => {
      choiceIndexMap[sub._id.toString()] = index;
    });

    const activeSubjectIds = targetSubjects.map(s => s._id);

    // Fetch evaluators assigned to these subjects or group subjects
    const evaluators = await User.find({
      role: 'EVALUATOR',
      $or: [
        { subjects: { $in: activeSubjectIds } },
        { groupSubjects: { $exists: true, $ne: [] } }
      ]
    }).lean();

    const subjectEvaluatorMap = {};
    const groupEvaluatorMap = {};
    evaluators.forEach(ev => {
      if (ev.subjects && Array.isArray(ev.subjects)) {
        ev.subjects.forEach(subId => {
          subjectEvaluatorMap[subId.toString()] = ev._id;
        });
      }
      if (ev.groupSubjects && Array.isArray(ev.groupSubjects)) {
        ev.groupSubjects.forEach(grp => {
          if (grp && !groupEvaluatorMap[grp]) {
            groupEvaluatorMap[grp] = ev._id;
          }
        });
      }
    });

    // Check past assignments for backlog filtering if backlog mode
    let latestAssignments = {};
    if (isBacklog) {
      const pastAssignments = await Assignment.find({
        studentId: student._id,
        subjectId: { $in: activeSubjectIds }
      }).lean();

      pastAssignments.forEach(a => {
        const key = a.subjectId.toString();
        if (!latestAssignments[key] || new Date(a.createdAt) > new Date(latestAssignments[key].createdAt)) {
          latestAssignments[key] = a;
        }
      });
    }

    for (const subject of targetSubjects) {
      let belongsToMe = true;
      let assignedGroupName = '';

      const studentSemLevel = getSemLevel(student.currentSemester);
      const subjectSemLevel = getSemLevel(subject.semester);

      // Skip past-semester subjects for promoted students in regular mode
      if (!isBacklog && subjectSemLevel < studentSemLevel) {
        belongsToMe = false;
      }

      // If backlog, only allocate if they missed it, were marked absent, or failed
      if (isBacklog) {
        const key = subject._id.toString();
        const assignment = latestAssignments[key];
        if (assignment) {
          if (assignment.isAbsent) {
            // Absent (whether Pending or Evaluated) is eligible for backlog
            belongsToMe = true;
          } else if (assignment.status === 'Evaluated') {
            const passMark = subject.subPassMarks != null ? subject.subPassMarks : (subject.maxMarks ? subject.maxMarks * 0.4 : 0);
            if (assignment.score >= passMark) {
              // Passed, so skip
              belongsToMe = false;
            }
          } else {
            // Already pending/submitted (and not absent), skip
            belongsToMe = false;
          }
        }
      }

      if (belongsToMe) {
        if (subject.studentChoice === 'C' || subject.studentChoice === 'c') {
          const fallbackIdx = choiceIndexMap[subject._id.toString()] || 0;
          const pedName = getStudentPedagogyName(student, subject, fallbackIdx);
          if (!pedName || String(pedName).trim() === '') {
            belongsToMe = false;
          } else {
            assignedGroupName = String(pedName).trim();
          }
        }
      }

      if (belongsToMe) {
        let evaluatorId = subjectEvaluatorMap[subject._id.toString()] || null;
        if (!evaluatorId && assignedGroupName && groupEvaluatorMap[assignedGroupName]) {
          evaluatorId = groupEvaluatorMap[assignedGroupName];
        }

        const subCodeUpper = String(subject.subCode || '').trim().toUpperCase();
        const subNameLower = String(subject.subName || '').trim().toLowerCase();
        const isObservationSub =
          subCodeUpper.includes('28A') ||
          subCodeUpper.includes('28B') ||
          subCodeUpper.includes('33A') ||
          subCodeUpper.includes('33B') ||
          subCodeUpper.includes('ORP') ||
          subNameLower.includes('observation');
        const resolvedPages = isObservationSub
          ? 26
          : (subject.defaultPages > 0 ? subject.defaultPages : pagesRequired);

        await Assignment.findOneAndUpdate(
          { studentId: student._id, subjectId: subject._id, mode: isBacklog ? 'Supply' : 'Regular' },
          {
            $set: {
              pagesRequired: resolvedPages,
              academicYear: academicYear || student.academicYear || '',
              deadline,
              createdBy,
              status: 'Pending',
              groupSubjectName: assignedGroupName,
              maxMarks: subject.maxMarks || 0,
              evaluatorId,
              mode: isBacklog ? 'Supply' : 'Regular',
              suggestedMarksDeadline: suggestedMarksDeadline ? new Date(suggestedMarksDeadline) : null
            },
            $unset: {
              filePath: 1,
              score: 1,
              feedback: 1,
              submittedAt: 1,
              studentNote: 1
            }
          },
          { upsert: true, new: true }
        );

        const sIdStr = student._id.toString();
        if (!studentAllocations[sIdStr]) {
          studentAllocations[sIdStr] = [];
        }
        const displayName = assignedGroupName
          ? `${subject.subName} (${assignedGroupName})`
          : subject.subName;
        studentAllocations[sIdStr].push(displayName);
      }
    }
  }

  (async () => {
    try {
      for (const [studentId, subjectNames] of Object.entries(studentAllocations)) {
        if (subjectNames.length === 0) continue;
        const student = students.find(s => s._id.toString() === studentId);
        if (student && student.email && student.email.trim() !== '') {
          await emailService.sendStudentAssignmentNotificationEmail({
            to: student.email.trim(),
            studentName: student.fullName,
            subjectNames,
            deadline
          });
        }
      }
    } catch (emailErr) {
      console.error('Failed to send student assignment notification emails:', emailErr.message);
    }
  })();

  return { message: 'Subjects assigned to students successfully.' };
};

exports.assignToEvaluator = async ({ assignmentIds, evaluatorId }) => {
  await Assignment.updateMany(
    { _id: { $in: assignmentIds } },
    { $set: { evaluatorId } }
  );
  return { message: 'Assignments delegated to evaluator successfully' };
};

exports.assignSubjectsToEvaluator = async (id, { allocations, subjectIds, groupSubjects }) => {
  const evaluator = await User.findById(id);
  if (!evaluator) throw new AppError('Evaluator not found', 404);

  const oldSubjectIds = (evaluator.subjects || []).map(sid => sid.toString());
  const oldGroupSubjects = [...(evaluator.groupSubjects || [])];

  let finalSubjectIds = [...oldSubjectIds];
  let finalGroupSubjects = [...oldGroupSubjects];

  if (allocations && Array.isArray(allocations) && allocations.length > 0) {
    for (const allocation of allocations) {
      const { subjectId, groupSubjectName, splitMethod, collegeIds, rollStart, rollEnd, valuationDeadline } = allocation;

      if (subjectId) {
        finalSubjectIds.push(subjectId.toString());
      }
      if (groupSubjectName && groupSubjectName.trim() !== '') {
        finalGroupSubjects.push(groupSubjectName.trim());
      }

      const updateFields = {
        evaluatorId: id
      };
      if (valuationDeadline) {
        updateFields.valuationDeadline = new Date(valuationDeadline);
      } else {
        updateFields.valuationDeadline = null;
      }

      const assignmentQuery = {
        suggestedMarks: { $ne: null }
      };
      if (subjectId) {
        assignmentQuery.subjectId = subjectId;
      } else if (groupSubjectName) {
        assignmentQuery.groupSubjectName = groupSubjectName;
      } else {
        continue;
      }

      if (splitMethod === 'COLLEGE' && collegeIds && collegeIds.length > 0) {
        const students = await User.find({ role: 'STUDENT', collegeId: { $in: collegeIds } }).select('_id');
        const studentIds = students.map(s => s._id);
        assignmentQuery.studentId = { $in: studentIds };
      } else if (splitMethod === 'RANGE') {
        const studentQuery = { role: 'STUDENT' };
        studentQuery.regdNo = {};
        if (rollStart) studentQuery.regdNo.$gte = rollStart.trim();
        if (rollEnd) studentQuery.regdNo.$lte = rollEnd.trim();

        const students = await User.find(studentQuery).select('_id');
        const studentIds = students.map(s => s._id);
        assignmentQuery.studentId = { $in: studentIds };
      }

      await Assignment.updateMany(
        assignmentQuery,
        { $set: updateFields }
      );
    }
  } else {
    if (subjectIds && subjectIds.length > 0) {
      finalSubjectIds = [...finalSubjectIds, ...subjectIds];
      await Assignment.updateMany(
        { subjectId: { $in: subjectIds } },
        { $set: { evaluatorId: id } }
      );
    }
    if (groupSubjects && groupSubjects.length > 0) {
      finalGroupSubjects = [...finalGroupSubjects, ...groupSubjects];
      await Assignment.updateMany(
        { groupSubjectName: { $in: groupSubjects } },
        { $set: { evaluatorId: id } }
      );
    }
  }

  evaluator.subjects = [...new Set(finalSubjectIds)];
  evaluator.groupSubjects = [...new Set(finalGroupSubjects)];

  await evaluator.save();
  await evaluator.populate('subjects');

  try {
    const allocatedRegularSubjects = await Subject.find({ _id: { $in: evaluator.subjects } }).lean();
    await emailService.sendEvaluatorAllocationEmail({
      to: evaluator.regdNo,
      evaluatorName: evaluator.fullName,
      password: evaluator.plainPassword || null,
      subjectList: allocatedRegularSubjects,
      groupSubjectList: evaluator.groupSubjects
    });
  } catch (emailErr) {
    console.error('Evaluator email notification failed:', emailErr.message);
  }

  const addedSubjects = finalSubjectIds.filter(id => !oldSubjectIds.includes(id));
  const addedGroupSubjects = finalGroupSubjects.filter(name => !oldGroupSubjects.includes(name));

  let diffMessages = [];
  if (addedSubjects.length > 0) diffMessages.push(`Added ${addedSubjects.length} regular subjects`);
  if (addedGroupSubjects.length > 0) diffMessages.push(`Added ${addedGroupSubjects.length} group subjects`);
  const diffString = diffMessages.length > 0 ? diffMessages.join(', ') : 'No subjects added';

  return { message: 'Subjects assigned successfully', evaluator, diffString };
};

exports.getSubjectsWithSubmissions = async (mode = 'Regular') => {
  const modeClause = mode === 'Supply'
    ? { mode: 'Supply' }
    : { $or: [{ mode: 'Regular' }, { mode: { $exists: false } }, { mode: null }] };

  const query = {
    status: { $ne: 'Pending' },
    isAbsent: { $ne: true },
    ...modeClause
  };

  const assignments = await Assignment.find(query).select('subjectId groupSubjectName evaluatorId').lean();

  const subjectsSet = new Set();
  const groupSubjectsSet = new Set();

  const unallocatedSubjectsSet = new Set();
  const unallocatedGroupSubjectsSet = new Set();

  assignments.forEach(a => {
    if (a.subjectId) {
      subjectsSet.add(a.subjectId.toString());
      if (!a.evaluatorId) unallocatedSubjectsSet.add(a.subjectId.toString());
    }
    if (a.groupSubjectName) {
      groupSubjectsSet.add(a.groupSubjectName);
      if (!a.evaluatorId) unallocatedGroupSubjectsSet.add(a.groupSubjectName);
    }
  });

  const fullyAllocatedSubjectIds = Array.from(subjectsSet).filter(id => !unallocatedSubjectsSet.has(id));
  const fullyAllocatedGroupNames = Array.from(groupSubjectsSet).filter(name => !unallocatedGroupSubjectsSet.has(name));

  return {
    subjectIds: Array.from(subjectsSet),
    groupSubjectNames: Array.from(groupSubjectsSet),
    fullyAllocatedSubjectIds,
    fullyAllocatedGroupNames
  };
};

exports.getSubjectAllocationStats = async ({ subjectId, groupSubjectName, subjects, mode = 'Regular' }) => {
  let query = {};

  if (subjects) {
    let parsedSubjects = [];
    try {
      parsedSubjects = typeof subjects === 'string' ? JSON.parse(subjects) : subjects;
    } catch (e) { }

    if (parsedSubjects.length > 0) {
      const orClauses = parsedSubjects.map(s => {
        if (s.subjectId) return { subjectId: s.subjectId };
        if (s.groupSubjectName) return { groupSubjectName: s.groupSubjectName };
        return null;
      }).filter(Boolean);
      if (orClauses.length > 0) query = { $or: orClauses };
    }
  } else if (subjectId) {
    query.subjectId = subjectId;
  } else if (groupSubjectName) {
    query.groupSubjectName = groupSubjectName;
  } else {
    throw new AppError('Subject is required', 400);
  }

  const submittedQuery = {
    ...query,
    status: { $ne: 'Pending' },
    isAbsent: { $ne: true }
  };

  const modeClause = mode === 'Supply'
    ? { mode: 'Supply' }
    : { $or: [{ mode: 'Regular' }, { mode: { $exists: false } }, { mode: null }] };

  const combinedAnd = [modeClause];
  if (query.$or) {
    combinedAnd.push({ $or: query.$or });
    delete submittedQuery.$or;
  }

  submittedQuery.$and = combinedAnd;

  const allAssignmentsForStats = await Assignment.find(submittedQuery)
    .populate('studentId', 'collegeId')
    .populate('evaluatorId', 'fullName regdNo _id')
    .lean();

  let total = 0;
  let allocated = 0;
  let unallocated = 0;

  const collegeStats = {}; // { [collegeId]: { total, allocated, pending } }
  const evaluatorStatsMap = {};

  allAssignmentsForStats.forEach(a => {
    total++;
    const colId = a.studentId?.collegeId?.toString();
    if (colId) {
      if (!collegeStats[colId]) collegeStats[colId] = { total: 0, allocated: 0, pending: 0 };
      collegeStats[colId].total++;
    }

    if (a.evaluatorId) {
      allocated++;
      if (colId) collegeStats[colId].allocated++;

      const evId = a.evaluatorId._id.toString();
      if (!evaluatorStatsMap[evId]) {
        evaluatorStatsMap[evId] = {
          _id: a.evaluatorId._id,
          fullName: a.evaluatorId.fullName,
          regdNo: a.evaluatorId.regdNo,
          count: 0
        };
      }
      evaluatorStatsMap[evId].count++;
    } else {
      unallocated++;
      if (colId) collegeStats[colId].pending++;
    }
  });

  return {
    total,
    allocated,
    unallocated,
    collegeStats,
    collegeCounts: Object.fromEntries(Object.entries(collegeStats).map(([k, v]) => [k, v.pending])), // for backward compatibility
    evaluators: Object.values(evaluatorStatsMap)
  };
};

exports.allocateSubjectBulk = async ({ subjectId, groupSubjectName, subjects, evaluatorId, splitMethod, count, collegeAllocations, rollStart, rollEnd, valuationDeadline, mode = 'Regular' }) => {
  const evaluator = await User.findById(evaluatorId);
  if (!evaluator) throw new AppError('Evaluator not found', 404);

  let parsedSubjects = [];
  if (subjects) {
    parsedSubjects = typeof subjects === 'string' ? JSON.parse(subjects) : subjects;
  } else if (subjectId) {
    parsedSubjects.push({ subjectId });
  } else if (groupSubjectName) {
    parsedSubjects.push({ groupSubjectName });
  } else {
    throw new AppError('Subject is required', 400);
  }

  let totalAllocated = 0;

  for (const s of parsedSubjects) {
    const query = { evaluatorId: null, status: { $ne: 'Pending' } };
    
    const modeClause = mode === 'Supply'
      ? { mode: 'Supply' }
      : { $or: [{ mode: 'Regular' }, { mode: { $exists: false } }, { mode: null }] };

    Object.assign(query, modeClause);
    if (s.subjectId) query.subjectId = s.subjectId;
    else if (s.groupSubjectName) query.groupSubjectName = s.groupSubjectName;
    else continue;

    let assignmentsToUpdate = [];

    if (splitMethod === 'COUNT' && count > 0) {
      const allAssig = await Assignment.find(query).populate('studentId', 'regdNo').select('_id studentId');
      allAssig.sort((a, b) => {
        const regA = String(a.studentId?.regdNo || '');
        const regB = String(b.studentId?.regdNo || '');
        return regA.localeCompare(regB, undefined, { numeric: true, sensitivity: 'base' });
      });
      assignmentsToUpdate = allAssig.slice(0, Number(count));
    } else if (splitMethod === 'COLLEGE' && collegeAllocations && collegeAllocations.length > 0) {
      for (const ca of collegeAllocations) {
        const students = await User.find({ role: 'STUDENT', collegeId: ca.id }).select('_id');
        const colQuery = { ...query, studentId: { $in: students.map(st => st._id) } };
        let colAssignments = [];
        if (ca.count && Number(ca.count) > 0) {
          const allColAssig = await Assignment.find(colQuery).populate('studentId', 'regdNo').select('_id studentId');
          allColAssig.sort((a, b) => {
            const regA = String(a.studentId?.regdNo || '');
            const regB = String(b.studentId?.regdNo || '');
            return regA.localeCompare(regB, undefined, { numeric: true, sensitivity: 'base' });
          });
          colAssignments = allColAssig.slice(0, Number(ca.count));
        } else {
          colAssignments = await Assignment.find(colQuery).select('_id');
        }
        assignmentsToUpdate.push(...colAssignments);
      }
    } else if (splitMethod === 'RANGE') {
      const studentQuery = { role: 'STUDENT', regdNo: {} };
      if (rollStart) studentQuery.regdNo.$gte = rollStart.trim();
      if (rollEnd) studentQuery.regdNo.$lte = rollEnd.trim();
      const students = await User.find(studentQuery).select('_id');
      query.studentId = { $in: students.map(st => st._id) };
      assignmentsToUpdate = await Assignment.find(query).select('_id');
    } else if (splitMethod === 'ALL') {
      assignmentsToUpdate = await Assignment.find(query).select('_id');
    }

    if (assignmentsToUpdate.length > 0) {
      const ids = assignmentsToUpdate.map(a => a._id);
      const updateFields = { evaluatorId };
      if (valuationDeadline) updateFields.valuationDeadline = new Date(valuationDeadline);

      await Assignment.updateMany({ _id: { $in: ids } }, { $set: updateFields });
      totalAllocated += ids.length;

      if (s.subjectId && !(evaluator.subjects || []).includes(s.subjectId.toString())) {
        evaluator.subjects = [...(evaluator.subjects || []), s.subjectId];
      }
      if (s.groupSubjectName && !(evaluator.groupSubjects || []).includes(s.groupSubjectName)) {
        evaluator.groupSubjects = [...(evaluator.groupSubjects || []), s.groupSubjectName];
      }
    }
  }

  if (totalAllocated === 0) {
    throw new AppError('No unallocated assignments found matching the criteria for the selected subjects.', 400);
  }

  await evaluator.save();

  try {
    const allocatedRegularSubjects = await Subject.find({ _id: { $in: evaluator.subjects } }).lean();
    await emailService.sendEvaluatorAllocationEmail({
      to: evaluator.regdNo,
      evaluatorName: evaluator.fullName,
      password: evaluator.plainPassword || null,
      subjectList: allocatedRegularSubjects,
      groupSubjectList: evaluator.groupSubjects
    });
  } catch (emailErr) {
    console.error('Evaluator email notification failed:', emailErr.message);
  }

  const diffString = `Allocated ${totalAllocated} assignments to ${evaluator.fullName}`;
  return { message: `Successfully allocated ${totalAllocated} assignments to evaluator.`, count: totalAllocated, diffString };
};

exports.reallocateEvaluator = async ({ assignmentId, newEvaluatorId, valuationDeadline }) => {
  if (!assignmentId) {
    throw new AppError('Assignment ID is required', 400);
  }

  if (!newEvaluatorId && !valuationDeadline) {
    throw new AppError('Must provide either a new evaluator or a new deadline', 400);
  }

  const assignment = await Assignment.findById(assignmentId).populate('subjectId evaluatorId');
  if (!assignment) {
    throw new AppError('Assignment not found', 404);
  }

  if (assignment.status === 'Evaluated') {
    throw new AppError('Cannot re-allocate an assignment that is already evaluated', 400);
  }

  let diffMessages = [];

  let subjectsUpdated = false;
  let newEvaluator = null;

  if (newEvaluatorId) {
    newEvaluator = await User.findById(newEvaluatorId);

    if (!newEvaluator || newEvaluator.role !== 'EVALUATOR') {
      throw new AppError('Invalid new evaluator selected', 400);
    }

    if (String(assignment.evaluatorId?._id) !== String(newEvaluatorId)) {
      const oldEvName = assignment.evaluatorId ? assignment.evaluatorId.fullName : 'None';
      diffMessages.push(`Evaluator changed from '${oldEvName}' to '${newEvaluator.fullName}'`);
    }

    assignment.evaluatorId = newEvaluatorId;

    // Add subject to evaluator's profile if not present
    if (assignment.subjectId) {
      const subId = assignment.subjectId._id || assignment.subjectId;
      if (!(newEvaluator.subjects || []).includes(subId.toString())) {
        newEvaluator.subjects = [...(newEvaluator.subjects || []), subId];
        subjectsUpdated = true;
      }
    } else if (assignment.groupSubjectName) {
      if (!(newEvaluator.groupSubjects || []).includes(assignment.groupSubjectName)) {
        newEvaluator.groupSubjects = [...(newEvaluator.groupSubjects || []), assignment.groupSubjectName];
        subjectsUpdated = true;
      }
    }
  }

  if (valuationDeadline) {
    const oldDate = assignment.valuationDeadline ? new Date(assignment.valuationDeadline).toISOString().split('T')[0] : 'None';
    const newDate = new Date(valuationDeadline).toISOString().split('T')[0];
    if (oldDate !== newDate) {
      diffMessages.push(`Deadline changed from '${oldDate}' to '${newDate}'`);
    }
    assignment.valuationDeadline = new Date(valuationDeadline);
  }

  const diffString = diffMessages.length > 0 ? diffMessages.join(', ') : 'No visible fields changed';

  await assignment.save();
  if (subjectsUpdated && newEvaluator) {
    await newEvaluator.save();
  }

  try {
    if (newEvaluator) {
      let allocatedRegularSubjects = [];
      if (newEvaluator.subjects && newEvaluator.subjects.length > 0) {
        allocatedRegularSubjects = await Subject.find({ _id: { $in: newEvaluator.subjects } }).lean();
      }

      await emailService.sendEvaluatorAllocationEmail({
        to: newEvaluator.regdNo, // Using regdNo as email for evaluators in this system
        evaluatorName: newEvaluator.fullName,
        password: null, // Don't send password for reallocation
        subjectList: allocatedRegularSubjects,
        groupSubjectList: newEvaluator.groupSubjects || []
      });
    }
  } catch (emailErr) {
    console.error('Evaluator email notification failed:', emailErr.message);
  }

  return { message: 'Re-allocation successful', assignment, diffString };
};

exports.extendEvaluatorDeadline = async ({ evaluatorIds, subjects, valuationDeadline, mode }) => {
  const hasEvaluators = evaluatorIds && Array.isArray(evaluatorIds) && evaluatorIds.length > 0;
  const hasSubjects = subjects && Array.isArray(subjects) && subjects.length > 0;

  if (!hasEvaluators && !hasSubjects) {
    throw new AppError('Either Evaluator IDs or Subjects are required.', 400);
  }

  if (!valuationDeadline) {
    throw new AppError('Valuation deadline is required.', 400);
  }

  let subjectQuery = [];
  if (hasSubjects) {
    subjects.forEach(sub => {
      if (sub.subjectId) {
        subjectQuery.push({ subjectId: sub.subjectId });
      } else if (sub.groupSubjectName) {
        subjectQuery.push({ groupSubjectName: sub.groupSubjectName });
      }
    });
  }

  const query = {};
  if (hasEvaluators) {
    query.evaluatorId = { $in: evaluatorIds };
  }

  if (mode === 'Supply') {
    query.mode = 'Supply';
  } else {
    query.$or = [{ mode: 'Regular' }, { mode: { $exists: false } }, { mode: null }];
  }

  if (subjectQuery.length > 0) {
    // We need to intersect the mode and evaluator conditions with the subject condition
    // So we use $and
    const finalQuery = {
      $and: [
        query,
        { $or: subjectQuery }
      ]
    };

    const result = await Assignment.updateMany(
      finalQuery,
      { $set: { valuationDeadline: new Date(valuationDeadline) } }
    );
    return { message: `Successfully extended deadline for ${result.modifiedCount} assignment(s).`, modifiedCount: result.modifiedCount };
  } else {
    // This case happens if only evaluatorIds are provided
    const result = await Assignment.updateMany(
      query,
      { $set: { valuationDeadline: new Date(valuationDeadline) } }
    );
    return { message: `Successfully extended deadline for ${result.modifiedCount} assignment(s).`, modifiedCount: result.modifiedCount };
  }
};

exports.getEvaluatorAssignmentsGrouped = async () => {
  return await Assignment.aggregate([
    { $match: { evaluatorId: { $ne: null } } },
    { $lookup: { from: 'users', localField: 'evaluatorId', foreignField: '_id', as: 'evaluator' } },
    { $unwind: '$evaluator' },
    { $lookup: { from: 'subjects', localField: 'subjectId', foreignField: '_id', as: 'subject' } },
    { $unwind: { path: '$subject', preserveNullAndEmptyArrays: true } },
    { $lookup: { from: 'users', localField: 'studentId', foreignField: '_id', as: 'student' } },
    { $unwind: { path: '$student', preserveNullAndEmptyArrays: true } },
    {
      $group: {
        _id: {
          evaluatorId: '$evaluatorId',
          subjectId: '$subjectId',
          groupSubjectName: '$groupSubjectName',
          mode: '$mode'
        },
        evaluatorName: { $first: '$evaluator.fullName' },
        evaluatorRegdNo: { $first: '$evaluator.regdNo' },
        subjectName: { $first: '$subject.subName' },
        evaluatedCount: {
          $sum: { $cond: [{ $eq: ['$status', 'Evaluated'] }, 1, 0] }
        },
        submittedCount: {
          $sum: { $cond: [{ $eq: ['$status', 'Submitted'] }, 1, 0] }
        },
        pendingCount: {
          $sum: { $cond: [{ $eq: ['$status', 'Pending'] }, 1, 0] }
        },
        students: {
          $push: {
            regdNo: '$student.regdNo',
            fullName: '$student.fullName'
          }
        }
      }
    },
    { $sort: { 'evaluatorName': 1, 'subjectName': 1 } }
  ]);
};

exports.resetAllAllocations = async () => {
  // 1. Reset all assignments
  // Unset evaluatorId, deadline, score, feedback, suggestedMarks.
  const resultAssignments = await Assignment.updateMany(
    {}, // all assignments
    {
      $set: { evaluatorId: null },
      $unset: {
        valuationDeadline: 1,
        score: 1,
        feedback: 1
      }
    }
  );

  // Set Evaluated ones to Pending (per user request)
  await Assignment.updateMany(
    { status: 'Evaluated' },
    { $set: { status: 'Pending' } }
  );

  // 2. Reset all evaluator users
  const resultEvaluators = await User.updateMany(
    { role: 'EVALUATOR' },
    {
      $set: { subjects: [], groupSubjects: [] }
    }
  );

  return {
    message: `Reset complete. ${resultAssignments.modifiedCount} assignments and ${resultEvaluators.modifiedCount} evaluators were updated.`
  };
};

exports.resetEvaluation = async (assignmentId, submissionDeadline, suggestedMarksDeadline) => {
  const assignment = await Assignment.findById(assignmentId);
  if (!assignment) {
    throw new AppError('Assignment not found.', 404);
  }

  // Clear evaluation and submission fields, set status to Pending
  assignment.status = 'Pending';
  assignment.score = null;
  assignment.feedback = null;
  assignment.evaluatorId = null;
  assignment.valuationDeadline = null;
  assignment.filePath = null;
  assignment.submittedAt = null;
  assignment.isAbsent = false;

  if (submissionDeadline) {
    assignment.deadline = new Date(submissionDeadline);
  }
  if (suggestedMarksDeadline) {
    assignment.suggestedMarksDeadline = new Date(suggestedMarksDeadline);
  }

  await assignment.save();

  return { message: 'Evaluation reset successfully. Student can now submit record.' };
};

exports.bulkResetEvaluation = async (assignmentIds, submissionDeadline, suggestedMarksDeadline) => {
  const updateFields = {
    status: 'Pending',
    score: null,
    feedback: null,
    evaluatorId: null,
    valuationDeadline: null,
    filePath: null,
    submittedAt: null,
    isAbsent: false
  };

  if (submissionDeadline) {
    updateFields.deadline = new Date(submissionDeadline);
  }
  if (suggestedMarksDeadline) {
    updateFields.suggestedMarksDeadline = new Date(suggestedMarksDeadline);
  }

  const result = await Assignment.updateMany(
    { _id: { $in: assignmentIds } },
    { $set: updateFields }
  );

  return { message: `Successfully reset ${result.modifiedCount} evaluations. Students can now submit records.` };
};

exports.manageSubjectAllocation = async ({
  evaluatorId,
  sourceEvaluatorId,
  subjectId,
  groupSubjectName,
  mode = 'Regular',
  action,
  actionType,
  targetEvaluatorId,
  valuationDeadline,
  includeEvaluated = false
}) => {
  const effectiveEvaluatorId = evaluatorId || sourceEvaluatorId;
  const effectiveAction = (action || actionType || '').toUpperCase();

  if (!effectiveEvaluatorId) {
    throw new AppError('Source evaluator ID is required.', 400);
  }
  if (!subjectId && !groupSubjectName) {
    throw new AppError('Either Subject ID or Group Subject Name is required.', 400);
  }
  if (!effectiveAction || !['UNASSIGN', 'TRANSFER'].includes(effectiveAction)) {
    throw new AppError('Action must be either UNASSIGN or TRANSFER.', 400);
  }

  const oldEvaluator = await User.findById(effectiveEvaluatorId);
  if (!oldEvaluator || oldEvaluator.role !== 'EVALUATOR') {
    throw new AppError('Source evaluator not found.', 404);
  }

  let targetEvaluator = null;
  if (effectiveAction === 'TRANSFER') {
    if (!targetEvaluatorId) {
      throw new AppError('Target evaluator ID is required for TRANSFER action.', 400);
    }
    if (String(targetEvaluatorId) === String(effectiveEvaluatorId)) {
      throw new AppError('Target evaluator must be different from source evaluator.', 400);
    }
    targetEvaluator = await User.findById(targetEvaluatorId);
    if (!targetEvaluator || targetEvaluator.role !== 'EVALUATOR') {
      throw new AppError('Target evaluator not found or invalid role.', 404);
    }
  }

  // Build Assignment match query
  const andConditions = [
    { evaluatorId: effectiveEvaluatorId }
  ];

  if (subjectId) {
    andConditions.push({ subjectId });
  }

  if (groupSubjectName) {
    andConditions.push({ groupSubjectName });
  } else {
    // If not a group/pedagogy subject, ensure we only match core assignments without groupSubjectName
    andConditions.push({
      $or: [{ groupSubjectName: null }, { groupSubjectName: { $exists: false } }]
    });
  }

  if (mode === 'Supply') {
    andConditions.push({ mode: 'Supply' });
  } else if (mode === 'Regular') {
    andConditions.push({
      $or: [{ mode: 'Regular' }, { mode: { $exists: false } }, { mode: null }]
    });
  }

  const query = { $and: andConditions };

  // Count evaluated records for safety awareness
  const evaluatedCount = await Assignment.countDocuments({
    ...query,
    status: 'Evaluated'
  });

  // Protect evaluated records unless explicitly requested
  if (!includeEvaluated) {
    query.status = { $ne: 'Evaluated' };
  }

  const totalMatching = await Assignment.countDocuments(query);
  if (totalMatching === 0) {
    if (evaluatedCount > 0 && !includeEvaluated) {
      throw new AppError(`All ${evaluatedCount} record(s) for this subject are already Evaluated. They are protected and cannot be changed without explicit confirmation. Check "Include evaluated records" to proceed.`, 400);
    }
    throw new AppError('No matching assignments found for this evaluator and subject.', 404);
  }

  // 1. Execute assignment updates
  if (effectiveAction === 'UNASSIGN') {
    await Assignment.updateMany(query, {
      $set: {
        evaluatorId: null,
        valuationDeadline: null
      }
    });
  } else if (effectiveAction === 'TRANSFER') {
    const updateFields = { evaluatorId: targetEvaluatorId };
    if (valuationDeadline) {
      updateFields.valuationDeadline = new Date(valuationDeadline);
    }
    await Assignment.updateMany(query, { $set: updateFields });

    // Update target evaluator profile
    let targetNeedsSave = false;
    if (subjectId) {
      const subIdStr = subjectId.toString();
      if (!(targetEvaluator.subjects || []).map(s => s.toString()).includes(subIdStr)) {
        targetEvaluator.subjects = [...(targetEvaluator.subjects || []), subjectId];
        targetNeedsSave = true;
      }
    }
    if (groupSubjectName) {
      if (!(targetEvaluator.groupSubjects || []).includes(groupSubjectName)) {
        targetEvaluator.groupSubjects = [...(targetEvaluator.groupSubjects || []), groupSubjectName];
        targetNeedsSave = true;
      }
    }
    if (targetNeedsSave) {
      await targetEvaluator.save();
    }

    // Attempt email notification to target evaluator
    try {
      const allocatedRegularSubjects = await Subject.find({ _id: { $in: targetEvaluator.subjects } }).lean();
      await emailService.sendEvaluatorAllocationEmail({
        to: targetEvaluator.regdNo,
        evaluatorName: targetEvaluator.fullName,
        password: null,
        subjectList: allocatedRegularSubjects,
        groupSubjectList: targetEvaluator.groupSubjects || []
      });
    } catch (emailErr) {
      console.error('Target evaluator notification email error:', emailErr.message);
    }
  }

  // 2. Automatically sync old evaluator profile if no remaining assignments exist
  let oldProfileCleaned = false;

  if (groupSubjectName) {
    const remainingGroupCount = await Assignment.countDocuments({
      evaluatorId: effectiveEvaluatorId,
      groupSubjectName
    });
    if (remainingGroupCount === 0) {
      oldEvaluator.groupSubjects = (oldEvaluator.groupSubjects || []).filter(g => g !== groupSubjectName);
      oldProfileCleaned = true;
    }
  }

  if (subjectId) {
    const remainingSubjectCount = await Assignment.countDocuments({
      evaluatorId: effectiveEvaluatorId,
      subjectId
    });
    if (remainingSubjectCount === 0) {
      const subIdStr = subjectId.toString();
      oldEvaluator.subjects = (oldEvaluator.subjects || []).filter(s => s.toString() !== subIdStr);
      oldProfileCleaned = true;
    }
  }

  if (oldProfileCleaned) {
    await oldEvaluator.save();
  }

  const subjectLabel = subjectId ? 'Subject' : (groupSubjectName ? `${groupSubjectName} (Pedagogy)` : 'Subject');
  const diffString = effectiveAction === 'UNASSIGN'
    ? `Unassigned ${totalMatching} record(s) of ${subjectLabel} from ${oldEvaluator.fullName}`
    : `Transferred ${totalMatching} record(s) of ${subjectLabel} from ${oldEvaluator.fullName} to ${targetEvaluator.fullName}`;

  return {
    success: true,
    message: diffString,
    action: effectiveAction,
    modifiedCount: totalMatching,
    evaluatedCountProtected: includeEvaluated ? 0 : evaluatedCount,
    oldProfileCleaned
  };
};
