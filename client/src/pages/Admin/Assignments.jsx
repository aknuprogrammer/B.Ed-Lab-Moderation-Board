import { useState, useEffect, useMemo } from 'react';
import { Users, BookOpen, AlertCircle, CheckCircle, Filter, Edit, Download, Upload, RefreshCw, Search, X, Activity, FileText, Trash2 } from 'lucide-react';
import axios from 'axios';
import SearchableDropdown from '../../components/SearchableDropdown';
import { downloadAssignmentScoresXlsx } from '../../utils/exportUtils';
import { API_BASE_URL } from '../../utils/config';
import ActivityFeed from '../../components/ActivityFeed';
import RecordFormatModal from '../../components/RecordFormatModal';
import ConfirmModal from '../../components/ConfirmModal';

/* ── Pagination component ── */
const Pagination = ({ total, page, onPage, pageSize = 10 }) => {
  const totalPages = Math.ceil(total / pageSize);
  if (totalPages <= 1) return null;

  const start = (page - 1) * pageSize + 1;
  const end = Math.min(page * pageSize, total);

  return (
    <div className="flex items-center justify-between px-6 py-4 border-t border-slate-100 bg-slate-50 flex-wrap gap-3">
      <span className="text-xs text-slate-500">
        Showing <span className="font-semibold text-slate-700">{start}–{end}</span> of <span className="font-semibold text-slate-700">{total}</span> records
      </span>
      <div className="flex items-center gap-1">
        <button
          onClick={() => onPage(1)}
          disabled={page === 1}
          className="px-2 py-1 rounded-md text-xs font-medium text-slate-600 bg-white border border-slate-200 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
        >
          «
        </button>
        <button
          onClick={() => onPage(page - 1)}
          disabled={page === 1}
          className="px-2.5 py-1 rounded-md text-xs font-semibold text-slate-600 bg-white border border-slate-200 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors flex items-center gap-1"
        >
          Prev
        </button>

        {Array.from({ length: totalPages }, (_, i) => i + 1)
          .filter(p => p === 1 || p === totalPages || Math.abs(p - page) <= 1)
          .reduce((acc, p, idx, arr) => {
            if (idx > 0 && p - arr[idx - 1] > 1) acc.push('…');
            acc.push(p);
            return acc;
          }, [])
          .map((p, i) =>
            p === '…' ? (
              <span key={`ellipsis-${i}`} className="px-1 text-slate-400 text-xs">…</span>
            ) : (
              <button
                key={p}
                onClick={() => onPage(p)}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer transition-colors ${p === page
                  ? 'bg-teal-700 text-white border border-teal-700'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                  }`}
              >
                {p}
              </button>
            )
          )
        }

        <button
          onClick={() => onPage(page + 1)}
          disabled={page === totalPages}
          className="px-2.5 py-1 rounded-md text-xs font-semibold text-slate-600 bg-white border border-slate-200 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors flex items-center gap-1"
        >
          Next
        </button>
        <button
          onClick={() => onPage(totalPages)}
          disabled={page === totalPages}
          className="px-2 py-1 rounded-md text-xs font-medium text-slate-600 bg-white border border-slate-200 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
        >
          »
        </button>
      </div>
    </div>
  );
};

const formatDateTime = (dateStr) => {
  if (!dateStr) return null;
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return null;
  return d.toLocaleString('en-GB', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  });
};

const AssignmentTable = ({
  title,
  data,
  currentPage,
  setCurrentPage,
  pageSize = 10,
  handleExportAssignments,
  onEditDeadline,
  onEditSuggestedDeadline,
  selectedAssignmentIds,
  onToggleSelect,
  onToggleSelectAll,
  loading = false,
  onDeleteAssignment
}) => {
  const pagedData = data.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const selectedSet = useMemo(() => new Set(selectedAssignmentIds), [selectedAssignmentIds]);
  const allIds = useMemo(() => data.map(a => a._id), [data]);
  const allSelected = allIds.length > 0 && allIds.every(id => selectedSet.has(id));
  const someSelected = !allSelected && allIds.some(id => selectedSet.has(id));

  const handleHeaderCheckboxChange = () => {
    if (allSelected) {
      onToggleSelectAll(allIds, false);
    } else {
      onToggleSelectAll(allIds, true);
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-md shadow-sm overflow-hidden animate-fadeIn mb-8">
      <div className="p-5 border-b border-slate-200 bg-slate-50 flex justify-between items-center flex-wrap gap-3">
        <h2 className="text-lg font-semibold text-slate-800 flex items-center">
          <CheckCircle className="h-5 w-5 mr-2 text-teal-600" />
          {title} ({data.length})
        </h2>
        {data.length > 0 && (
          <button
            onClick={() => handleExportAssignments(data)}
            className="flex items-center px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-md text-xs font-semibold shadow-sm transition-colors cursor-pointer"
          >
            <Download className="h-4 w-4 mr-2" />
            Export Excel
          </button>
        )}
      </div>
      <div className="overflow-x-auto elegant-scrollbar">
        <table className="w-full text-sm animate-fadeIn">
          <thead>
            <tr className="bg-teal-700 text-white text-sm font-semibold">
              <th className="px-4 py-3 text-left w-10">
                <input
                  type="checkbox"
                  ref={el => { if (el) el.indeterminate = someSelected; }}
                  checked={allSelected}
                  onChange={handleHeaderCheckboxChange}
                  className="h-4 w-4 text-white focus:ring-teal-500 border-slate-300 rounded cursor-pointer"
                />
              </th>
              <th className="px-4 py-3 text-left whitespace-nowrap">Subject</th>
              <th className="px-4 py-3 text-left whitespace-nowrap">Mode</th>
              <th className="px-4 py-3 text-left whitespace-nowrap">Student</th>
              <th className="px-4 py-3 text-left whitespace-nowrap">Roll No.</th>
              <th className="px-4 py-3 text-left whitespace-nowrap">Pages</th>
              <th className="px-4 py-3 text-left whitespace-nowrap">Record Submission Deadline</th>
              <th className="px-4 py-3 text-left whitespace-nowrap">Suggested Marks Deadline</th>
              <th className="px-4 py-3 text-left whitespace-nowrap">Uploaded At</th>
              <th className="px-4 py-3 text-left whitespace-nowrap">Status</th>
              <th className="px-4 py-3 text-center whitespace-nowrap">Action</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan="12" className="px-6 py-12 text-center text-slate-500">
                  <div className="flex flex-col items-center justify-center gap-2">
                    <RefreshCw className="h-6 w-6 text-teal-600 animate-spin" />
                    <span className="text-xs font-medium">Loading records...</span>
                  </div>
                </td>
              </tr>
            ) : (
              pagedData.map((assignment) => (
                <tr key={assignment._id} className="border-b border-slate-100 hover:bg-teal-50 transition-colors">
                  <td className="px-4 py-2.5 text-center">
                    <input
                      type="checkbox"
                      checked={selectedSet.has(assignment._id)}
                      onChange={() => onToggleSelect(assignment._id)}
                      className="h-4 w-4 text-teal-600 focus:ring-teal-500 border-slate-300 rounded cursor-pointer"
                    />
                  </td>
                  <td className="px-4 py-2.5 text-slate-700 whitespace-nowrap text-sm">
                    <p className="font-medium text-slate-900">{assignment.subjectId?.subName || assignment.groupSubjectName}</p>
                    <p className="text-xs text-slate-500">{assignment.subjectId?.subCode}</p>
                  </td>
                  <td className="px-4 py-2.5 text-slate-700 whitespace-nowrap text-sm">
                    <span className={`inline-flex items-center px-2.5 py-0.5 rounded text-xs font-bold
                      ${assignment.mode === 'Supply'
                        ? 'bg-purple-100 text-purple-800 border border-purple-200'
                        : 'bg-blue-100 text-blue-800 border border-blue-200'}
                    `}>
                      {assignment.mode || 'Regular'}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-slate-700 whitespace-nowrap text-sm font-medium text-slate-900">{assignment.studentId?.fullName}</td>
                  <td className="px-4 py-2.5 text-slate-700 whitespace-nowrap text-sm">{assignment.studentId?.regdNo}</td>
                  <td className="px-4 py-2.5 text-slate-700 whitespace-nowrap text-sm">{assignment.pagesRequired}</td>
                  <td className="px-4 py-2.5 text-slate-700 whitespace-nowrap text-sm">
                    <div className="flex items-center gap-2">
                      {new Date(assignment.deadline).toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' })}
                      {onEditDeadline && (assignment.status === 'Pending' || assignment.isAbsent || assignment.score === 0 || assignment.score === '0' || assignment.score === null || assignment.score === undefined) && (
                        <button
                          onClick={() => onEditDeadline(assignment)}
                          className="text-slate-400 hover:text-teal-600 transition-colors cursor-pointer p-1"
                          title="Edit Deadline"
                        >
                          <Edit className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-2.5 text-slate-700 whitespace-nowrap text-sm">
                    <div className="flex items-center gap-2">
                      {assignment.suggestedMarksDeadline ? (
                        new Date(assignment.suggestedMarksDeadline).toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' })
                      ) : (
                        <span className="text-slate-400 italic text-xs">Not Set</span>
                      )}
                      {onEditSuggestedDeadline && (assignment.status === 'Pending' || assignment.isAbsent || assignment.score === 0 || assignment.score === '0' || assignment.score === null || assignment.score === undefined) && (
                        <button
                          onClick={() => onEditSuggestedDeadline(assignment)}
                          className="text-slate-400 hover:text-teal-600 transition-colors cursor-pointer p-1"
                          title="Edit Suggested Marks Deadline"
                        >
                          <Edit className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-2.5 text-slate-700 whitespace-nowrap text-sm">
                    {assignment.submittedAt ? (
                      <span className="font-medium text-slate-800 text-xs">
                        {formatDateTime(assignment.submittedAt)}
                      </span>
                    ) : (
                      <span className="text-slate-400 italic text-xs">Pending Upload</span>
                    )}
                  </td>
                  <td className="px-4 py-2.5 text-slate-700 whitespace-nowrap text-sm">
                    <div className="flex flex-col gap-1 items-start">
                      {(() => {
                        const isSubmitted = !!assignment.filePath || assignment.status === 'Submitted' || (assignment.status === 'Evaluated' && !assignment.isAbsent);
                        let isDeadlinePassed = false;
                        if (assignment.deadline) {
                          const d = new Date(assignment.deadline);
                          d.setHours(23, 59, 59, 999);
                          isDeadlinePassed = new Date() > d;
                        }

                        if (assignment.status === 'Evaluated' && !assignment.isAbsent) {
                          const isZero = assignment.score === 0 || assignment.score === '0' || assignment.score === null || assignment.score === undefined || assignment.score === '';
                          return (
                            <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                              isZero ? 'bg-rose-100 text-rose-800 border border-rose-200' : 'bg-green-100 text-green-800'
                            }`}>
                              {isZero ? 'Evaluated (0 Marks)' : `Evaluated (${assignment.score})`}
                            </span>
                          );
                        }
                        if (assignment.status === 'Submitted' || isSubmitted) {
                          return (
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-100 text-blue-800">
                              Submitted
                            </span>
                          );
                        }
                        // if (isDeadlinePassed || assignment.isAbsent) {
                        //   return (
                        //     <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 border border-amber-200">
                        //       Submission Deadline Completed
                        //     </span>
                        //   );
                        // }
                        return (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-yellow-100 text-yellow-800">
                            Pending
                          </span>
                        );
                      })()}
                      {assignment.studentNote && !assignment.studentNote.toLowerCase().includes('absent') && !assignment.studentNote.toLowerCase().includes('missed') && (
                        <span className="text-[10px] bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded border border-slate-200 truncate max-w-[120px]" title={assignment.studentNote}>
                          Has Note
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-2.5 text-center">
                    <div className="flex items-center justify-center gap-2">
                      {assignment.filePath ? (
                        <a
                          href={`${API_BASE_URL}${assignment.filePath}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-teal-50 hover:bg-teal-600 text-teal-700 hover:text-white border border-teal-200 hover:border-teal-600 rounded-md text-xs font-semibold transition-all cursor-pointer shadow-sm"
                          title="View Record PDF"
                        >
                          <FileText className="h-4 w-4" /> View
                        </a>
                      ) : (
                        <span className="text-slate-400 italic text-xs">—</span>
                      )}
                      {onDeleteAssignment && (
                        <button
                          onClick={() => onDeleteAssignment(assignment)}
                          className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors cursor-pointer"
                          title="Delete Assignment"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
            {!loading && data.length === 0 && (
              <tr>
                <td colSpan="12" className="px-6 py-8 text-center text-slate-400">
                  No assignments have been generated yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <Pagination total={data.length} page={currentPage} onPage={setCurrentPage} pageSize={pageSize} />
    </div>
  );
};

const Assignments = () => {
  const [filters, setFilters] = useState({ colleges: [], courses: [], semesters: [] });
  const [selectedCollege, setSelectedCollege] = useState('');
  const [selectedCourse, setSelectedCourse] = useState('');
  const [selectedSemester, setSelectedSemester] = useState('');

  const [students, setStudents] = useState([]);
  const [availableSubjects, setAvailableSubjects] = useState([]);
  const [studentSearch, setStudentSearch] = useState('');
  const [selectedStudents, setSelectedStudents] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [currentPage, setCurrentPage] = useState(1);
  const [activeTab, setActiveTab] = useState('generate');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (error) {
      const timer = setTimeout(() => setError(''), 4000);
      return () => clearTimeout(timer);
    }
  }, [error]);

  useEffect(() => {
    if (message) {
      const timer = setTimeout(() => setMessage(''), 4000);
      return () => clearTimeout(timer);
    }
  }, [message]);

  const [pagesRequired, setPagesRequired] = useState(30);
  const [deadline, setDeadline] = useState('');
  const [suggestedMarksDeadline, setSuggestedMarksDeadline] = useState('');

  const [selectedAssignmentIds, setSelectedAssignmentIds] = useState([]);
  const [bulkSubmissionDeadline, setBulkSubmissionDeadline] = useState('');
  const [bulkSuggestedDeadline, setBulkSuggestedDeadline] = useState('');

  const [mode, setMode] = useState('Regular');
  const [showActivity, setShowActivity] = useState(false);
  const [showRecordFormatModal, setShowRecordFormatModal] = useState(false);
  const [refreshTrigger, setRefreshTrigger] = useState(0);

  const [confirmModal, setConfirmModal] = useState({
    isOpen: false,
    title: '',
    message: '',
    variant: 'info',
    isAlert: true,
    onConfirm: null
  });

  const showAlert = (title, message, variant = 'warning') => {
    setConfirmModal({
      isOpen: true,
      title,
      message,
      variant,
      isAlert: true,
      onConfirm: () => setConfirmModal(prev => ({ ...prev, isOpen: false }))
    });
  };

  const [showUploadModal, setShowUploadModal] = useState(false);
  const [uploadSemester, setUploadSemester] = useState('');
  const [uploadingFee, setUploadingFee] = useState(false);

  const handleFeeUpload = async (e) => {
    e.preventDefault();
    if (!uploadSemester) return setError('Please select a semester');
    const file = document.getElementById('backlogFile')?.files[0];
    if (!file) return setError('Please select an Excel file');

    const formData = new FormData();
    formData.append('file', file);
    formData.append('semester', uploadSemester);

    try {
      setUploadingFee(true);
      setError('');
      setMessage('');
      const res = await axios.post(`${API_BASE_URL}/api/admin/bulk-upload/backlogfees`, formData, {
        headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
      });
      setMessage(res.data.message);
      setTimeout(() => setMessage(''), 4000);
      setShowUploadModal(false);
      if (selectedSemester !== uploadSemester) {
        setSelectedSemester(uploadSemester);
      } else {
        fetchAssignments(); // Trigger a re-render if semester didn't change
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to upload Backlog Fees.');
    } finally {
      setUploadingFee(false);
    }
  };

  const [loadingAssignments, setLoadingAssignments] = useState(false);

  const fetchAssignments = async () => {
    try {
      setLoadingAssignments(true);
      const res = await axios.get(`${API_BASE_URL}/api/admin/assignments`, {
        headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
      });
      setAssignments(res.data);
      setSelectedAssignmentIds([]);
    } catch (err) {
      console.error('Failed to load assignments');
    } finally {
      setLoadingAssignments(false);
    }
  };

  const handleExportAssignments = (dataToExport) => {
    try {
      const rows = (dataToExport || assignments).map(a => ({
        collegeName: a.studentId?.collegeId?.collegeName || "ADIKAVI NANNAYA UNIVERSITY",
        course: a.studentId?.courseId?.courseName || "Programme",
        academicYear: a.academicYear || "",
        semester: a.studentId?.currentSemester || a.subjectId?.semester || "",
        mode: a.mode || "Regular",
        registeredNumber: a.studentId?.regdNo || "",
        fullName: a.studentId?.fullName || "",
        subjectTitle: a.subjectId?.subName || a.groupSubjectName || "",
        maxMarks: a.maxMarks || a.subjectId?.maxMarks || 100,
        marksAwarded: a.score,
        remarks: a.feedback || ""
      }));

      downloadAssignmentScoresXlsx(rows, "generated-assignments-report");
    } catch (err) {
      console.error("Export failed", err);
      alert("Failed to export assignments. Please try again.");
    }
  };

  // 1. Fetch available filters on mount
  useEffect(() => {
    const fetchFilters = async () => {
      try {
        const res = await axios.get(`${API_BASE_URL}/api/admin/assignment-filters`, {
          headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
        });
        setFilters(res.data);
      } catch (err) {
        console.error('Failed to load filters');
      }
    };
    fetchFilters();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchAssignments();
  }, []);

  // 2. Fetch students when filters change
  useEffect(() => {
    const fetchData = async () => {
      try {
        const params = new URLSearchParams();
        if (selectedCollege) params.append('collegeCode', selectedCollege);
        if (selectedCourse) params.append('courseCode', selectedCourse);
        if (selectedSemester) params.append('semester', selectedSemester);
        params.append('mode', mode);

        const res = await axios.get(`${API_BASE_URL}/api/admin/assignment-data?${params.toString()}`, {
          headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
        });

        setStudents(res.data.students || []);
        setAvailableSubjects(res.data.subjects || []);

        // Reset selections and student search when filters change
        setSelectedStudents([]);
        setStudentSearch('');
      } catch (err) {
        console.error('Failed to load data');
      }
    };
    fetchData();
  }, [selectedCollege, selectedCourse, selectedSemester, mode]);

  const toggleStudent = (id) => {
    setSelectedStudents(prev =>
      prev.includes(id) ? prev.filter(s => s !== id) : [...prev, id]
    );
  };

  const getSemLevel = (sem) => {
    if (!sem) return 0;
    const s = String(sem).trim().toUpperCase();
    if (s === '1-1' || s === '1' || s === 'I' || s.includes('SEM 1') || s.includes('SEMESTER 1') || s.includes('SEMESTER I')) return 1;
    if (s === '1-2' || s === '2' || s === 'II' || s.includes('SEM 2') || s.includes('SEMESTER 2') || s.includes('SEMESTER II')) return 2;
    if (s === '2-1' || s === '3' || s === 'III' || s.includes('SEM 3') || s.includes('SEMESTER 3') || s.includes('SEMESTER III')) return 3;
    if (s === '2-2' || s === '4' || s === 'IV' || s.includes('SEM 4') || s.includes('SEMESTER 4') || s.includes('SEMESTER IV')) return 4;
    const num = parseInt(s, 10);
    return isNaN(num) ? 0 : num;
  };

  const studentAssignedSubjectCount = useMemo(() => {
    const counts = new Map();
    const targetMode = mode === 'Backlog' ? 'Supply' : 'Regular';
    const targetSemLevel = selectedSemester ? getSemLevel(selectedSemester) : null;

    assignments.forEach(a => {
      const aStudentId = (a.studentId?._id || a.studentId)?.toString();
      const aMode = a.mode || 'Regular';
      const aSem = a.subjectId?.semester || a.studentId?.currentSemester;

      if (aStudentId && aMode === targetMode) {
        if (!targetSemLevel || getSemLevel(aSem) === targetSemLevel) {
          counts.set(aStudentId, (counts.get(aStudentId) || 0) + 1);
        }
      }
    });
    return counts;
  }, [assignments, mode, selectedSemester]);

  const fullyAssignedStudentsSet = useMemo(() => {
    const set = new Set();
    const reqCount = availableSubjects.length;
    studentAssignedSubjectCount.forEach((count, sId) => {
      if (reqCount > 0 ? count >= reqCount : count > 0) {
        set.add(sId);
      }
    });
    return set;
  }, [studentAssignedSubjectCount, availableSubjects]);

  const filteredStudents = useMemo(() => {
    if (!studentSearch) return students;
    const query = studentSearch.toLowerCase();
    return students.filter(s =>
      (s.fullName || '').toLowerCase().includes(query) ||
      (s.regdNo || '').toLowerCase().includes(query)
    );
  }, [students, studentSearch]);

  const handleSelectAllStudents = () => {
    const visibleSelectableStudents = filteredStudents.filter(s => !fullyAssignedStudentsSet.has(s._id.toString()));
    const visibleSelectableIds = visibleSelectableStudents.map(s => s._id);
    const allVisibleSelectableSelected = visibleSelectableIds.length > 0 &&
      visibleSelectableIds.every(id => selectedStudents.includes(id));

    if (allVisibleSelectableSelected) {
      setSelectedStudents(prev => prev.filter(id => !visibleSelectableIds.includes(id)));
    } else {
      setSelectedStudents(prev => {
        const union = new Set([...prev, ...visibleSelectableIds]);
        return Array.from(union);
      });
    }
  };

  const unassignedSelectedCount = useMemo(() => {
    return selectedStudents.filter(id => !fullyAssignedStudentsSet.has(id.toString())).length;
  }, [selectedStudents, fullyAssignedStudentsSet]);

  const handleAssign = async () => {
    const unassignedSelectedIds = selectedStudents.filter(id => !fullyAssignedStudentsSet.has(id.toString()));

    if (unassignedSelectedIds.length === 0) {
      return setError('Please select at least one student who requires record assignments.');
    }
    if (!deadline || !suggestedMarksDeadline || !pagesRequired) {
      return setError('Please fill in Submission Deadline, Suggested Marks Deadline and Required Pages.');
    }

    setMessage('');
    setError('');

    try {
      await axios.post(`${API_BASE_URL}/api/admin/assign-subjects`, {
        studentIds: unassignedSelectedIds,
        pagesRequired,
        deadline,
        suggestedMarksDeadline: suggestedMarksDeadline || undefined,
        mode: mode === 'Backlog' ? 'Supply' : 'Regular'
      }, {
        headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
      });

      setMessage(`Successfully generated assignments for ${unassignedSelectedIds.length} student(s).`);
      setTimeout(() => setMessage(''), 4000);
      setSelectedStudents([]);
      setSuggestedMarksDeadline('');
      setRefreshTrigger(prev => prev + 1);
      setSelectedCollege('');
      setSelectedCourse('');
      setSelectedSemester('');
      fetchAssignments();
      setActiveTab('list');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to assign subjects.');
    }
  };

  const [listCollege, setListCollege] = useState('');
  const [listCourse, setListCourse] = useState('');
  const [listSemester, setListSemester] = useState('');
  const [listStatus, setListStatus] = useState('');
  const [listSearch, setListSearch] = useState('');
  const [showSearch, setShowSearch] = useState(false);

  // Extract unique options from assignments
  const listColleges = useMemo(() => {
    const map = new Map();
    assignments.forEach(a => {
      const col = a.studentId?.collegeId;
      if (col && col.collegeName) map.set(col._id, col.collegeName);
    });
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [assignments]);

  const listCourses = useMemo(() => {
    const map = new Map();
    assignments.forEach(a => {
      if (listCollege && a.studentId?.collegeId?._id !== listCollege) return;
      const crs = a.studentId?.courseId;
      if (crs && crs.courseName) map.set(crs._id, crs.courseName);
    });
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [assignments, listCollege]);

  const listSemesters = useMemo(() => {
    const sems = new Set();
    assignments.forEach(a => {
      if (listCollege && a.studentId?.collegeId?._id !== listCollege) return;
      if (listCourse && a.studentId?.courseId?._id !== listCourse) return;
      if (a.subjectId?.semester) sems.add(a.subjectId.semester);
    });
    return Array.from(sems).sort((a, b) => a - b);
  }, [assignments, listCollege, listCourse]);

  // Reset dependent filters
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { setListCourse(''); setListSemester(''); }, [listCollege]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { setListSemester(''); }, [listCourse]);

  const filteredAssignments = useMemo(() => {
    return assignments.filter(a => {
      // Dropdown filters
      if (listCollege && a.studentId?.collegeId?._id !== listCollege) return false;
      if (listCourse && a.studentId?.courseId?._id !== listCourse) return false;
      if (listSemester && String(a.subjectId?.semester) !== String(listSemester)) return false;

      if (listStatus === 'ZeroMarks') {
        const isZero = (a.status === 'Evaluated' && (a.score === 0 || a.score === '0' || a.score === null || a.score === undefined || a.score === '')) || a.isAbsent === true;
        if (!isZero) return false;
      } else if (listStatus && a.status !== listStatus) {
        return false;
      }

      // Search filter
      if (listSearch) {
        const q = listSearch.toLowerCase();
        const regdNo = (a.studentId?.regdNo || '').toLowerCase();
        const fName = (a.studentId?.fullName || '').toLowerCase();
        if (!regdNo.includes(q) && !fName.includes(q)) return false;
      }
      return true;
    });
  }, [assignments, listCollege, listCourse, listSemester, listStatus, listSearch]);

  const regularAssignments = useMemo(() => filteredAssignments.filter(a => a.mode !== 'Supply'), [filteredAssignments]);
  const supplyAssignments = useMemo(() => filteredAssignments.filter(a => a.mode === 'Supply'), [filteredAssignments]);

  const [regularPage, setRegularPage] = useState(1);
  const [supplyPage, setSupplyPage] = useState(1);

  const toggleSelectAssignment = (id) => {
    setSelectedAssignmentIds(prev =>
      prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
    );
  };

  const handleToggleSelectAll = (ids, select) => {
    setSelectedAssignmentIds(prev => {
      if (select) {
        return [...new Set([...prev, ...ids])];
      } else {
        const removeSet = new Set(ids);
        return prev.filter(id => !removeSet.has(id));
      }
    });
  };

  const handleEditDeadline = async (assignment) => {
    const currentDeadline = new Date(assignment.deadline).toISOString().split('T')[0];
    const newDeadline = window.prompt("Enter new deadline (YYYY-MM-DD):", currentDeadline);
    if (!newDeadline || newDeadline === currentDeadline) return;

    // Simple validation for YYYY-MM-DD
    if (!/^\d{4}-\d{2}-\d{2}$/.test(newDeadline)) {
      alert("Invalid date format. Please use YYYY-MM-DD.");
      return;
    }

    try {
      setMessage('Updating deadline...');
      const res = await axios.put(`${API_BASE_URL}/api/admin/record/assignments/${assignment._id}`,
        { deadline: newDeadline },
        { headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } }
      );
      setMessage(res.data.message || 'Deadline updated successfully!');
      fetchAssignments();
      setRefreshTrigger(prev => prev + 1);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update deadline');
    }
    setTimeout(() => { setMessage(''); setError(''); }, 3000);
  };

  const handleEditSuggestedDeadline = async (assignment) => {
    const currentDeadline = assignment.suggestedMarksDeadline
      ? new Date(assignment.suggestedMarksDeadline).toISOString().split('T')[0]
      : '';
    const newDeadline = window.prompt("Enter new Suggested Marks Deadline (YYYY-MM-DD):", currentDeadline);
    if (newDeadline === null || newDeadline === currentDeadline) return;

    if (newDeadline.trim() && !/^\d{4}-\d{2}-\d{2}$/.test(newDeadline.trim())) {
      alert("Invalid date format. Please use YYYY-MM-DD.");
      return;
    }

    try {
      setMessage('Updating suggested marks deadline...');
      const res = await axios.put(`${API_BASE_URL}/api/admin/record/assignments/${assignment._id}`,
        { suggestedMarksDeadline: newDeadline.trim() || null },
        { headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } }
      );
      setMessage(res.data.message || 'Suggested marks deadline updated successfully!');
      fetchAssignments();
      setRefreshTrigger(prev => prev + 1);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update suggested marks deadline');
    }
    setTimeout(() => { setMessage(''); setError(''); }, 3000);
  };

  const handleBulkUpdateDeadlines = async () => {
    if (!bulkSubmissionDeadline && !bulkSuggestedDeadline) {
      showAlert("Missing Selection", "Please select at least one deadline (Submission Deadline or Suggested Marks Deadline) to update.", "warning");
      return;
    }
    if (bulkSubmissionDeadline && !/^\d{4}-\d{2}-\d{2}$/.test(bulkSubmissionDeadline)) {
      showAlert("Invalid Date Format", "Invalid date format for Submission Deadline. Please use YYYY-MM-DD.", "warning");
      return;
    }
    if (bulkSuggestedDeadline && !/^\d{4}-\d{2}-\d{2}$/.test(bulkSuggestedDeadline)) {
      showAlert("Invalid Date Format", "Invalid date format for Suggested Marks Deadline. Please use YYYY-MM-DD.", "warning");
      return;
    }
    try {
      setMessage('Updating deadlines...');
      const BATCH_SIZE = 2000;
      const totalCount = selectedAssignmentIds.length;

      for (let i = 0; i < totalCount; i += BATCH_SIZE) {
        const batchIds = selectedAssignmentIds.slice(i, i + BATCH_SIZE);
        const payload = { assignmentIds: batchIds };
        if (bulkSubmissionDeadline) payload.deadline = bulkSubmissionDeadline;
        if (bulkSuggestedDeadline) payload.suggestedMarksDeadline = bulkSuggestedDeadline;

        await axios.put(`${API_BASE_URL}/api/admin/assignments/bulk-deadline`, payload, {
          headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
        });

        if (totalCount > BATCH_SIZE) {
          const processed = Math.min(i + BATCH_SIZE, totalCount);
          setMessage(`Updating deadlines... (${processed} / ${totalCount})`);
        }
      }

      setMessage(`Successfully updated deadlines for ${totalCount} assignment(s)!`);
      setSelectedAssignmentIds([]);
      setBulkSubmissionDeadline('');
      setBulkSuggestedDeadline('');
      fetchAssignments();
      setRefreshTrigger(prev => prev + 1);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update deadlines');
    }
    setTimeout(() => { setMessage(''); setError(''); }, 4000);
  };

  const handleDeleteAssignment = (assignment) => {
    showAlert(
      "Delete Assignment",
      `Are you sure you want to delete the assignment for ${assignment.studentId?.fullName}?`,
      "danger",
      async () => {
        try {
          setMessage('Deleting assignment...');
          const res = await axios.delete(`${API_BASE_URL}/api/admin/record/assignments/${assignment._id}`, {
            headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
          });
          setMessage(res.data.message || 'Assignment deleted successfully!');
          fetchAssignments();
          setRefreshTrigger(prev => prev + 1);
        } catch (err) {
          setError(err.response?.data?.message || 'Failed to delete assignment');
        }
        setTimeout(() => { setMessage(''); setError(''); }, 4000);
      }
    );
  };

  return (
    <div className="px-4 py-6 w-full">
      {showActivity && (
        <ActivityFeed
          actionTypes={['EXTEND_DEADLINE', 'CREATE_ASSIGNMENT', 'UPDATE_ASSIGNMENT', 'REALLOCATE_EVALUATOR', 'ALLOCATE_EVALUATOR']}
          onClose={() => setShowActivity(false)}
          refreshTrigger={refreshTrigger}
        />
      )}
      <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Manage Assignments</h1>
          <p className="text-slate-500 text-sm mt-0.5">Generate subject assignments for students, handle backlogs, and view all records.</p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() => setShowRecordFormatModal(true)}
            className="flex items-center cursor-pointer gap-2 px-4 py-2 mt-1 bg-teal-800 hover:bg-teal-900 text-white shadow-sm rounded-md text-sm font-medium transition-colors"
          >
            <FileText className="h-4 w-4 text-teal-200" />
            View Record Format
          </button>
          <button
            onClick={() => setShowActivity(true)}
            className="flex items-center cursor-pointer gap-2 px-4 py-2 mt-1 bg-white border border-slate-200 shadow-sm rounded-md text-slate-700 hover:bg-slate-50 transition-colors text-sm font-medium sm:mr-[130px]"
          >
            <Activity className="h-4 w-4 text-teal-600" />
            Activity History
          </button>
        </div>
      </div>

      <div className="flex overflow-x-auto elegant-scrollbar border-b border-slate-200 mb-6 whitespace-nowrap">
        <button
          onClick={() => { setActiveTab('generate'); setCurrentPage(1); setError(''); setMessage(''); }}
          className={`px-5 py-2.5 font-medium text-sm transition-all border-b-2 cursor-pointer rounded-t-md ${activeTab === 'generate'
            ? 'border-teal-600 text-teal-700 font-semibold bg-teal-50/30'
            : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300'
            }`}
        >
          Generate Records
        </button>

        <button
          onClick={() => { setActiveTab('list'); setCurrentPage(1); setError(''); setMessage(''); }}
          className={`px-5 py-2.5 font-medium text-sm transition-all border-b-2 cursor-pointer rounded-t-md ${activeTab === 'list'
            ? 'border-teal-600 text-teal-700 font-semibold bg-teal-50/30'
            : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300'
            }`}
        >
          Generated Records ({assignments.length})
        </button>
      </div>

      {/* --- TOAST NOTIFICATIONS --- */}
      {message && (
        <div className="fixed bottom-6 right-6 z-50 p-4 bg-teal-50 border border-teal-200 text-teal-800 rounded-lg flex items-center gap-3 shadow-xl animate-fadeIn min-w-[300px]">
          <CheckCircle className="h-5 w-5 flex-shrink-0" />
          <span className="font-medium text-sm">{message}</span>
        </div>
      )}

      {error && (
        <div className="fixed bottom-6 right-6 z-50 p-4 bg-red-50 border border-red-200 text-red-800 rounded-lg flex items-center gap-3 shadow-xl animate-fadeIn min-w-[300px]">
          <AlertCircle className="h-5 w-5 flex-shrink-0 text-red-600" />
          <span className="font-medium text-sm">{error}</span>
        </div>
      )}

      {/* --- GENERATE TAB --- */}
      {activeTab === 'generate' && (
        <>
          {/* Mode Selector */}
          <div className="bg-white p-4 rounded-md shadow-sm border border-slate-200 mb-6 flex items-center justify-between">
            <div className="flex items-center gap-4">
              <label className="text-sm font-semibold text-slate-700">Assignment Mode:</label>
              <select
                className="border border-slate-300 rounded-md px-4 py-2 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-teal-500 w-48"
                value={mode}
                onChange={(e) => setMode(e.target.value)}
              >
                <option value="Regular">Regular Subjects</option>
                <option value="Backlog">Backlog / Supply</option>
              </select>
            </div>

            {mode === 'Backlog' && (
              <button
                onClick={() => setShowUploadModal(true)}
                className="text-sm font-semibold px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white rounded-md flex items-center gap-2 transition-colors shadow-sm"
              >
                <Upload className="h-4 w-4" />
                Upload Backlog Fees
              </button>
            )}
          </div>
          {/* Filters Card */}
          <div className="bg-white p-5 rounded-md shadow-sm border border-slate-200 mb-8 grid grid-cols-1 md:grid-cols-3 gap-4 items-end animate-fadeIn">
            <div>
              <SearchableDropdown
                label="College"
                placeholder="-- Select College --"
                options={filters.colleges.map(c => ({ value: c.collegeCode, label: `${c.collegeCode} - ${c.collegeName}` }))}
                value={selectedCollege}
                onChange={(val) => {
                  setSelectedCollege(val);
                  setSelectedCourse('');
                  setSelectedSemester('');
                }}
              />
            </div>
            <div>
              <SearchableDropdown
                label="Course"
                placeholder="-- Select Course --"
                options={filters.courses.map(c => ({ value: c.courseCode, label: `${c.courseCode} - ${c.courseName}` }))}
                value={selectedCourse}
                onChange={(val) => {
                  setSelectedCourse(val);
                  setSelectedSemester('');
                }}
              />
            </div>
            <div>
              <SearchableDropdown
                label="Semester"
                placeholder="-- Select Semester --"
                options={filters.semesters?.map(sem => ({ value: sem, label: sem })) || []}
                value={selectedSemester}
                onChange={setSelectedSemester}
              />
            </div>
          </div>

          {/* Grid Layout for Students and Assignment Parameters */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 animate-fadeIn items-start">
            {/* Students Panel */}
            <div className="lg:col-span-2 bg-white border border-slate-200 rounded-md shadow-sm overflow-hidden flex flex-col h-[650px]">
              <div className="p-5 border-b border-slate-200 bg-slate-50 flex justify-between items-center flex-wrap gap-2">
                <h2 className="text-lg font-semibold text-slate-800 flex items-center">
                  <Users className="h-5 w-5 mr-2 text-teal-600" />
                  Select Students
                </h2>
                <div className="flex items-center gap-3">
                  <button
                    onClick={handleSelectAllStudents}
                    className="text-xs font-semibold text-teal-600 hover:text-teal-800 hover:underline cursor-pointer"
                  >
                    {filteredStudents.length > 0 && filteredStudents.every(s => selectedStudents.includes(s._id)) ? 'Deselect All' : 'Select All'}
                  </button>
                  <span className="text-xs font-medium bg-teal-100 text-teal-700 px-2.5 py-1 rounded-full">
                    {selectedStudents.length} Selected
                  </span>
                </div>
              </div>

              {/* Student Search Box */}
              {students.length > 0 && (
                <div className="p-3 border-b border-slate-100 bg-slate-50/50">
                  <div className="relative flex items-center">
                    <Search className="absolute left-3 h-4 w-4 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Search by student name or roll number..."
                      value={studentSearch}
                      onChange={(e) => setStudentSearch(e.target.value)}
                      className="w-full pl-9 pr-8 py-1.5 text-sm bg-white border border-slate-200 rounded-md outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500 transition-all"
                    />
                    {studentSearch && (
                      <button onClick={() => setStudentSearch('')} className="absolute right-3 text-slate-400 hover:text-slate-600 cursor-pointer">
                        <X className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              )}

              <div className="flex-1 overflow-y-auto elegant-scrollbar p-4 space-y-2">
                {students.length === 0 ? (
                  <p className="text-sm text-slate-500 text-center py-10">Select College, Course and Semester to view students.</p>
                ) : filteredStudents.length === 0 ? (
                  <p className="text-sm text-slate-500 text-center py-10">No students match your search query.</p>
                ) : (
                  filteredStudents.map(student => {
                    const count = studentAssignedSubjectCount.get(student._id.toString()) || 0;
                    const reqCount = availableSubjects.length;
                    const isFullyAssigned = reqCount > 0 ? (count >= reqCount) : (count > 0);
                    const isPartiallyAssigned = count > 0 && !isFullyAssigned;

                    return (
                      <label
                        key={student._id}
                        className={`flex items-center p-3 border rounded-md transition-colors ${isFullyAssigned
                            ? 'border-slate-100 bg-slate-50/50 cursor-not-allowed opacity-60'
                            : selectedStudents.includes(student._id)
                              ? 'border-teal-500 bg-teal-50 cursor-pointer'
                              : 'border-slate-200 hover:bg-slate-50 cursor-pointer'
                          }`}
                      >
                        <input
                          type="checkbox"
                          disabled={isFullyAssigned}
                          className={`w-4 h-4 text-teal-600 border-slate-300 rounded focus:ring-teal-500 ${isFullyAssigned ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'}`}
                          checked={!isFullyAssigned && selectedStudents.includes(student._id)}
                          onChange={() => toggleStudent(student._id)}
                        />
                        <div className="ml-3 flex-1 flex justify-between items-center">
                          <div>
                            <p className={`text-sm font-medium ${isFullyAssigned ? 'text-slate-400' : 'text-slate-900'}`}>{student.fullName}</p>
                            <p className={`text-xs ${isFullyAssigned ? 'text-slate-400/80' : 'text-slate-500'}`}>
                              {student.regdNo} • Grp: {student.groupId?.groupCode || 'N/A'} • Sem: {student.currentSemester || 'N/A'}
                            </p>
                          </div>
                          {isFullyAssigned && (
                            <span className="inline-flex px-2 py-0.5 text-[10px] font-bold text-teal-800 bg-teal-50 border border-teal-200 rounded-md">
                              Fully Assigned {reqCount > 0 ? `(${count}/${reqCount})` : ''}
                            </span>
                          )}
                          {isPartiallyAssigned && (
                            <span className="inline-flex px-2 py-0.5 text-[10px] font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-md">
                              Partially Assigned ({count}/{reqCount})
                            </span>
                          )}
                        </div>
                      </label>
                    );
                  })
                )}
              </div>
            </div>

            {/* Assignment Parameters Panel */}
            <div className="lg:col-span-1 bg-white border border-slate-200 rounded-md shadow-sm overflow-hidden flex flex-col">
              <div className="p-5 border-b border-slate-200 bg-slate-50">
                <h2 className="text-lg font-semibold text-slate-800 flex items-center">
                  <BookOpen className="h-5 w-5 mr-2 text-teal-600" />
                  Assignment Parameters
                </h2>
                <p className="text-xs text-slate-500 mt-1">Specify deadlines and limits to generate assignments for all matching semester subjects.</p>
              </div>

              <div className="p-5 space-y-4">
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                    Submission Deadline <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="date"
                    value={deadline}
                    onChange={(e) => setDeadline(e.target.value)}
                    className="w-full border border-slate-300 rounded-md px-3 py-2 focus:ring-2 focus:ring-teal-500 focus:border-teal-500 outline-none transition-all text-slate-800 bg-white"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                    Suggested Marks Deadline <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="date"
                    value={suggestedMarksDeadline}
                    onChange={(e) => setSuggestedMarksDeadline(e.target.value)}
                    className="w-full border border-slate-300 rounded-md px-3 py-2 focus:ring-2 focus:ring-teal-500 focus:border-teal-500 outline-none transition-all text-slate-800 bg-white"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                    Req. Pages <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="number"
                    value={pagesRequired}
                    onChange={(e) => setPagesRequired(Number(e.target.value))}
                    className="w-full border border-slate-300 rounded-md px-3 py-2 focus:ring-2 focus:ring-teal-500 focus:border-teal-500 outline-none transition-all text-slate-800 bg-white"
                    min="1"
                  />
                </div>
              </div>

              <div className="p-5 bg-slate-50 border-t border-slate-100 flex flex-col gap-2">
                <button
                  onClick={handleAssign}
                  disabled={unassignedSelectedCount === 0}
                  className={`w-full font-semibold py-2.5 rounded-md transition-colors text-sm flex items-center justify-center gap-2 ${unassignedSelectedCount === 0
                    ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                    : 'bg-teal-600 hover:bg-teal-700 text-white cursor-pointer shadow-sm'
                    }`}
                >
                  Generate Assignments
                </button>
                {unassignedSelectedCount > 0 && (
                  <p className="text-[11px] text-center text-slate-500">
                    Generating assignments for <span className="font-semibold text-teal-700">{unassignedSelectedCount}</span> student(s).
                  </p>
                )}
              </div>
            </div>
          </div>
        </>
      )}

      {/* --- LIST TAB --- */}
      {activeTab === 'list' && (
        <div>
          {/* Filters Panel */}
          <div className="bg-white rounded-xl shadow-sm border border-slate-200 mb-6 overflow-hidden animate-fade-in">
            <div className="px-5 py-4 border-b border-slate-100 bg-slate-50/50 flex items-center justify-between">
              <div className="flex items-center gap-2 text-slate-700 font-semibold">
                <Filter className="h-5 w-5 text-teal-600" />
                Filter Generated Assignments
              </div>

              <button
                onClick={() => {
                  setListCollege(''); setListCourse(''); setListSemester(''); setListStatus(''); setListSearch(''); setShowSearch(false);
                }}
                className="text-xs font-medium text-slate-500 hover:text-teal-600 transition-colors flex items-center gap-1 bg-white border border-slate-200 px-2.5 py-1.5 rounded-md hover:bg-slate-50 cursor-pointer"
              >
                <X className="h-3 w-3" />
                Clear Filters
              </button>
            </div>

            <div className="p-5">
              <div className="flex flex-col md:flex-row items-end gap-3">

                {/* Search Toggle Button */}
                <button
                  onClick={() => setShowSearch(!showSearch)}
                  className={`cursor-pointer text-white w-[38px] h-[38px] rounded-md transition-colors shadow-sm focus:outline-none flex items-center justify-center flex-shrink-0 ${showSearch ? 'bg-slate-700 hover:bg-slate-800' : 'bg-teal-600 hover:bg-teal-700'}`}
                  title="Toggle Search"
                >
                  <Search className="h-5 w-5" />
                </button>

                {/* College Filter */}
                <div className="w-full md:flex-1 min-w-[150px]">
                  <label className="block text-xs font-semibold text-slate-600 mb-1.5 uppercase tracking-wider">College</label>
                  <select
                    value={listCollege}
                    onChange={(e) => setListCollege(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 transition-all text-slate-700 cursor-pointer"
                  >
                    <option value="">All Colleges</option>
                    {listColleges.map(c => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>

                {/* Course Filter */}
                <div className="w-full md:flex-1 min-w-[150px]">
                  <label className="block text-xs font-semibold text-slate-600 mb-1.5 uppercase tracking-wider">Course</label>
                  <select
                    value={listCourse}
                    onChange={(e) => setListCourse(e.target.value)}
                    disabled={!listCollege}
                    className="w-full bg-slate-50 border border-slate-200 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 transition-all text-slate-700 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <option value="">All Courses</option>
                    {listCourses.map(c => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>

                {/* Semester Filter */}
                <div className="w-full md:flex-1 min-w-[120px]">
                  <label className="block text-xs font-semibold text-slate-600 mb-1.5 uppercase tracking-wider">Semester</label>
                  <select
                    value={listSemester}
                    onChange={(e) => setListSemester(e.target.value)}
                    disabled={!listCourse}
                    className="w-full bg-slate-50 border border-slate-200 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 transition-all text-slate-700 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <option value="">All Semesters</option>
                    {listSemesters.map(s => (
                      <option key={s} value={s}>Semester {s}</option>
                    ))}
                  </select>
                </div>

                {/* Status Filter */}
                <div className="w-full md:flex-1 min-w-[120px]">
                  <label className="block text-xs font-semibold text-slate-600 mb-1.5 uppercase tracking-wider">Status</label>
                  <select
                    value={listStatus}
                    onChange={(e) => setListStatus(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 transition-all text-slate-700 cursor-pointer"
                  >
                    <option value="">All Statuses</option>
                    <option value="Pending">Pending</option>
                    <option value="Submitted">Submitted</option>
                    <option value="Evaluated">Evaluated</option>
                    <option value="ZeroMarks">Zero (0) Marks / Absent</option>
                  </select>
                </div>

              </div>

              {/* Toggled Search Box */}
              {showSearch && (
                <div className="mt-4 pt-4 border-t border-slate-100 animate-fadeIn">
                  <div className="relative max-w-sm bg-slate-50 border border-slate-200 rounded-lg p-1.5">
                    <div className="relative flex items-center">
                      <Search className="absolute left-3 h-4 w-4 text-slate-400" />
                      <input
                        type="text"
                        autoFocus
                        placeholder="Search by Registration No or Name..."
                        value={listSearch}
                        onChange={(e) => setListSearch(e.target.value)}
                        className="w-full pl-9 pr-6 py-1.5 text-sm bg-transparent outline-none text-slate-800 font-medium"
                      />
                      {listSearch && (
                        <button onClick={() => setListSearch('')} className="absolute right-3 text-slate-400 hover:text-slate-600 focus:outline-none cursor-pointer">
                          <X className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
            <div className="px-5 py-3 border-t border-slate-100 bg-slate-50/50 flex justify-end">
              <div className="text-xs text-slate-500 font-medium">
                Showing <span className="text-teal-700 font-bold">{filteredAssignments.length}</span> matching records
              </div>
            </div>
          </div>

          {/* Bulk Update Action Bar */}
          {selectedAssignmentIds.length > 0 && (
            <div className="bg-teal-50 border border-teal-200 rounded-md p-4 mb-6 flex flex-col lg:flex-row items-center justify-between gap-4 animate-fadeIn shadow-sm">
              <div className="text-sm text-teal-800 font-semibold flex items-center gap-2">
                <CheckCircle className="h-5 w-5 text-teal-600" />
                <span>{selectedAssignmentIds.length} assignments selected</span>
              </div>
              <div className="flex flex-wrap items-center gap-4">
                <div className="flex items-center gap-2">
                  <label className="text-xs font-semibold text-slate-700">Sub. Deadline:</label>
                  <input
                    type="date"
                    className="border border-slate-300 rounded px-2.5 py-1 text-sm focus:ring-2 focus:ring-teal-500 focus:border-teal-500 outline-none text-slate-800 bg-white"
                    value={bulkSubmissionDeadline}
                    onChange={(e) => setBulkSubmissionDeadline(e.target.value)}
                  />
                </div>
                <div className="h-6 w-px bg-slate-200 hidden lg:block" />
                <div className="flex items-center gap-2">
                  <label className="text-xs font-semibold text-slate-700">Suggested Deadline:</label>
                  <input
                    type="date"
                    className="border border-slate-300 rounded px-2.5 py-1 text-sm focus:ring-2 focus:ring-teal-500 focus:border-teal-500 outline-none text-slate-800 bg-white"
                    value={bulkSuggestedDeadline}
                    onChange={(e) => setBulkSuggestedDeadline(e.target.value)}
                  />
                </div>
                <button
                  onClick={handleBulkUpdateDeadlines}
                  className="px-4 py-1.5 bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold rounded-md shadow-sm transition-colors cursor-pointer"
                >
                  Update Deadlines
                </button>
                <button
                  onClick={() => {
                    setSelectedAssignmentIds([]);
                    setBulkSubmissionDeadline('');
                    setBulkSuggestedDeadline('');
                  }}
                  className="text-xs text-slate-500 hover:text-slate-700 font-semibold cursor-pointer border border-slate-300 bg-white px-3 py-1.5 rounded-md hover:bg-slate-50 transition-colors"
                >
                  Clear
                </button>
              </div>
            </div>
          )}

          <AssignmentTable
            title="Regular Assignments"
            data={regularAssignments}
            currentPage={regularPage}
            setCurrentPage={setRegularPage}
            handleExportAssignments={handleExportAssignments}
            onEditDeadline={handleEditDeadline}
            onEditSuggestedDeadline={handleEditSuggestedDeadline}
            selectedAssignmentIds={selectedAssignmentIds}
            onToggleSelect={toggleSelectAssignment}
            onToggleSelectAll={handleToggleSelectAll}
            loading={loadingAssignments}
            onDeleteAssignment={handleDeleteAssignment}
          />

          <AssignmentTable
            title="Supply (Backlog) Assignments"
            data={supplyAssignments}
            currentPage={supplyPage}
            setCurrentPage={setSupplyPage}
            handleExportAssignments={handleExportAssignments}
            onEditDeadline={handleEditDeadline}
            onEditSuggestedDeadline={handleEditSuggestedDeadline}
            selectedAssignmentIds={selectedAssignmentIds}
            onToggleSelect={toggleSelectAssignment}
            onToggleSelectAll={handleToggleSelectAll}
            loading={loadingAssignments}
            onDeleteAssignment={handleDeleteAssignment}
          />
        </div>
      )}
      {showUploadModal && (
        <div className="fixed inset-0 z-[60] bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4 animate-fadeIn">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md overflow-hidden" onClick={e => e.stopPropagation()}>
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-2 text-teal-700">
                <Upload className="h-5 w-5" />
                <h3 className="text-lg font-semibold">Upload Backlog Fees</h3>
              </div>
              <button onClick={() => setShowUploadModal(false)} className="text-slate-400 hover:text-slate-600 transition-colors cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleFeeUpload} className="p-6">
              <div className="mb-5">
                <label className="block text-sm font-semibold text-slate-700 mb-1.5">Semester</label>
                <select
                  required
                  value={uploadSemester}
                  onChange={(e) => setUploadSemester(e.target.value)}
                  className="w-full border border-slate-300 rounded-md px-3 py-2 text-sm focus:ring-2 focus:ring-teal-500 focus:border-teal-500 outline-none transition-all text-slate-800"
                >
                  <option value="">-- Select Semester --</option>
                  {filters.semesters?.map(sem => (
                    <option key={sem} value={sem}>{sem}</option>
                  ))}
                </select>
              </div>

              <div className="mb-6">
                <label className="block text-sm font-semibold text-slate-700 mb-1.5">Excel File</label>
                <input
                  type="file"
                  id="backlogFile"
                  accept=".xlsx,.xls"
                  required
                  className="w-full text-sm text-slate-500 file:mr-4 file:py-2 file:px-4 file:rounded-md file:border-0 file:text-sm file:font-semibold file:bg-teal-50 file:text-teal-700 hover:file:bg-teal-100 transition-colors"
                />
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowUploadModal(false)}
                  className="px-4 py-2 border border-slate-300 text-slate-700 font-medium rounded-md text-sm hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={uploadingFee}
                  className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white font-medium rounded-md text-sm transition-colors flex items-center gap-2 disabled:opacity-50 cursor-pointer"
                >
                  {uploadingFee && <RefreshCw className="h-4 w-4 animate-spin" />}
                  {uploadingFee ? 'Uploading...' : 'Upload Data'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Record Format Modal */}
      <RecordFormatModal
        isOpen={showRecordFormatModal}
        onClose={() => setShowRecordFormatModal(false)}
      />

      {/* Dynamic Confirm / Alert Modal */}
      <ConfirmModal
        isOpen={confirmModal.isOpen}
        onClose={() => setConfirmModal(prev => ({ ...prev, isOpen: false }))}
        onConfirm={confirmModal.onConfirm}
        title={confirmModal.title}
        message={confirmModal.message}
        variant={confirmModal.variant}
        confirmText={confirmModal.confirmText}
        cancelText={confirmModal.cancelText}
        isAlert={confirmModal.isAlert}
        loading={confirmModal.loading}
      />
    </div>
  );
};

export default Assignments;
