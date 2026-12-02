import { createBrowserRouter, Navigate } from 'react-router-dom';
import { Landing } from '../pages/Landing';
import { Login } from '../pages/Login';
import { Join } from '../pages/Join';
import { Privacy } from '../pages/Privacy';
import { NotFound } from '../pages/NotFound';
import { StudentHome } from '../pages/student/Home';
import { InvestigationDesk } from '../pages/student/Case';
import { StudentReport } from '../pages/student/Report';
import { StudentArchive } from '../pages/student/Archive';
import { TeacherDashboard } from '../pages/teacher/Dashboard';
import { TeacherCaseList } from '../pages/teacher/CaseList';
import { CaseBuilder } from '../pages/teacher/CaseBuilder';
import { CaseReview } from '../pages/teacher/CaseReview';
import { CaseEditor } from '../pages/teacher/CaseEditor';
import { TeacherGuide } from '../pages/teacher/Guide';
import { TeacherSessionReport } from '../pages/teacher/SessionReport';
import { TeacherSettings } from '../pages/teacher/Settings';
import { AdminOps } from '../pages/admin/Ops';
import { AdminTeachers } from '../pages/admin/Teachers';
import { RequireAdmin, RequireStudent, RequireTeacher } from '../components/routing/Guards';

export const router = createBrowserRouter([
  { path: '/', element: <Landing /> },
  { path: '/login', element: <Login /> },
  { path: '/join', element: <Join /> },
  { path: '/privacy', element: <Privacy /> },
  {
    path: '/student',
    element: (
      <RequireStudent>
        <StudentHome />
      </RequireStudent>
    ),
  },
  {
    path: '/student/case/:caseId',
    element: (
      <RequireStudent>
        <InvestigationDesk />
      </RequireStudent>
    ),
  },
  {
    path: '/student/report/:sessionId',
    element: (
      <RequireStudent>
        <StudentReport />
      </RequireStudent>
    ),
  },
  {
    path: '/student/archive',
    element: (
      <RequireStudent>
        <StudentArchive />
      </RequireStudent>
    ),
  },
  {
    path: '/teacher',
    element: (
      <RequireTeacher>
        <TeacherDashboard />
      </RequireTeacher>
    ),
  },
  {
    path: '/teacher/cases',
    element: (
      <RequireTeacher>
        <TeacherCaseList />
      </RequireTeacher>
    ),
  },
  {
    path: '/teacher/cases/new',
    element: (
      <RequireTeacher>
        <CaseBuilder />
      </RequireTeacher>
    ),
  },
  {
    path: '/teacher/cases/:caseId',
    element: (
      <RequireTeacher>
        <CaseReview />
      </RequireTeacher>
    ),
  },
  {
    path: '/teacher/cases/:caseId/edit',
    element: (
      <RequireTeacher>
        <CaseEditor />
      </RequireTeacher>
    ),
  },
  {
    path: '/teacher/sessions/:sessionId',
    element: (
      <RequireTeacher>
        <TeacherSessionReport />
      </RequireTeacher>
    ),
  },
  {
    path: '/teacher/settings',
    element: (
      <RequireTeacher>
        <TeacherSettings />
      </RequireTeacher>
    ),
  },
  {
    path: '/teacher/guide',
    element: (
      <RequireTeacher>
        <TeacherGuide />
      </RequireTeacher>
    ),
  },
  {
    path: '/admin',
    element: <Navigate to="/admin/teachers" replace />,
  },
  {
    path: '/admin/teachers',
    element: (
      <RequireAdmin>
        <AdminTeachers />
      </RequireAdmin>
    ),
  },
  {
    path: '/admin/ops',
    element: (
      <RequireAdmin>
        <AdminOps />
      </RequireAdmin>
    ),
  },
  { path: '*', element: <NotFound /> },
]);
