import { createRouter, createWebHistory } from 'vue-router'
import { refreshSessionSingleFlight } from '@/api/sessionRefresh'
import { useAuthStore } from '@/stores/authStore'

import TeacherLayout from '@/layouts/TeacherLayout.vue'
import StudentLayout from '@/layouts/StudentLayout.vue'
import AuthLayout from '@/layouts/AuthLayout.vue'
import Login from '@/views/auth/Login.vue'
import Register from '@/views/auth/Register.vue'
import DashboardTeacher from '@/views/teacher/Dashboard.vue'
import ClassManage from '@/views/teacher/ClassManage.vue'
import ExamManage from '@/views/teacher/ExamManage.vue'
import Reports from '@/views/teacher/Reports.vue'
import SessionManage from '@/views/teacher/SessionManage.vue'
import DashboardStudent from '@/views/student/Dashboard.vue'
import JoinClass from '@/views/student/JoinClass.vue'
import ClassDetailStudent from '@/views/student/ClassDetail.vue'
import MySessions from '@/views/student/MySessions.vue'
import Results from '@/views/student/Results.vue'
import ResultDetail from '@/views/student/ResultDetail.vue'
import Profile from '@/views/shared/Profile.vue'
import ChangePassword from '@/views/shared/ChangePassword.vue'
import DetailClass from '@/views/teacher/DetailClass.vue'
import ExamDetail from '@/views/teacher/ExamDetail.vue'
import CreateExam from '@/views/teacher/CreateExam.vue'
import CreateExamFile from '@/views/teacher/CreateExamFile.vue'
import CreateExamQuestion from '@/views/teacher/CreateExamQuestion.vue'
import TakeExam from '@/views/student/TakeExam.vue'
import SessionFollow from '@/views/teacher/SessionFollow.vue'
import QuestionBank from '@/views/teacher/QuestionBank.vue'
import SessionPrepare from '@/views/student/SessionPrepare.vue'
import AdminLogin from '@/views/auth/AdminLogin.vue'
import AdminLayout from '@/layouts/AdminLayout.vue'
import DashboardAdmin from '@/views/admin/DashboardAdmin.vue'
import UsersManage from '@/views/admin/UsersManage.vue'
import AdminReports from '@/views/admin/AdminReports.vue'
import AdminAuditLogs from '@/views/admin/AdminAuditLogs.vue'
import AdminAnnouncements from '@/views/admin/AdminAnnouncements.vue'
import StudentKnowledgeMap from '@/views/student/KnowledgeMap.vue'
import StudentMyReports from '@/views/student/MyReports.vue'
import TeacherStudentKnowledgeMap from '@/views/teacher/StudentKnowledgeMap.vue'
import ExamIntegrityTimeline from '@/views/teacher/ExamIntegrityTimeline.vue'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/',
      redirect: '/auth/login',
    },

    {
      path: '/auth',
      component: AuthLayout,
      children: [
        {
          path: 'login',
          name: 'login',
          meta: { title: 'Đăng nhập' },
          component: Login,
        },
        {
          path: 'register',
          name: 'register',
          meta: { title: 'Đăng ký' },
          component: Register,
        },
      ],
    },
    {
      path: '/auth/system-admin/login',
      name: 'admin-login',
      meta: { title: 'Đăng nhập quản trị' },
      component: AdminLogin,
    },
    {
      path: '/teacher',
      component: TeacherLayout,
      children: [
        {
          path: 'dashboard',
          name: 'teacher-dashboard',
          meta: { title: 'Tổng quan' },
          component: DashboardTeacher,
        },
        {
          path: 'class-manage',
          name: 'teacher-classes',
          meta: { title: 'Quản lý lớp học' },
          component: ClassManage,
        },
        {
          path: 'question-bank',
          name: 'teacher-question-bank',
          meta: { title: 'Ngân hàng câu hỏi' },
          component: QuestionBank,
        },
        {
          path: 'class-manage/:id',
          name: 'teacher-class-detail',
          meta: { title: 'Chi tiết lớp học' },
          component: DetailClass,
        },
        {
          path: 'exam-manage',
          name: 'teacher-exams',
          meta: { title: 'Quản lý đề thi' },
          component: ExamManage,
        },
        {
          path: 'exam-manage/create-exam',
          meta: { title: 'Tạo đề thi thủ công' },
          component: CreateExam,
        },
        {
          path: 'exam-manage/create-exam-file',
          meta: { title: 'Tạo đề thi từ file' },
          component: CreateExamFile,
        },
        {
          path: 'exam-manage/create-exam-question',
          name: 'teacher-create-exam-question',
          meta: { title: 'Tạo đề thi từ ngân hàng câu hỏi' },
          component: CreateExamQuestion,
        },
        {
          path: 'exam-manage/:id',
          name: 'teacher-exam-detail',
          meta: { title: 'Chi tiết đề thi' },
          component: ExamDetail,
        },
        {
          path: 'session-manage',
          name: 'teacher-sessions',
          meta: { title: 'Tổ chức ca thi' },
          component: SessionManage,
        },
        {
          path: 'session-manage/:id',
          name: 'teacher-session-follow',
          meta: { title: 'Theo dõi ca thi' },
          component: SessionFollow,
        },
        {
          path: 'session-manage/:id/integrity',
          name: 'teacher-session-integrity',
          meta: { title: 'Toàn vẹn bài thi' },
          component: ExamIntegrityTimeline,
        },
        {
          path: 'session-manage/:id/integrity/:participantId',
          name: 'teacher-participant-integrity',
          meta: { title: 'Toàn vẹn bài thi' },
          component: ExamIntegrityTimeline,
        },
        {
          path: 'reports',
          name: 'teacher-reports',
          meta: { title: 'Báo cáo thống kê' },
          component: Reports,
        },
        {
          path: 'students/:id/knowledge-map',
          name: 'teacher-student-knowledge-map',
          meta: { title: 'Đánh giá năng lực học sinh' },
          component: TeacherStudentKnowledgeMap,
        },
        {
          path: 'profile',
          name: 'teacher-profile',
          meta: { title: 'Tài khoản' },
          component: Profile,
        },
        {
          path: 'change-password',
          name: 'teacher-password',
          meta: { title: 'Đổi mật khẩu' },
          component: ChangePassword,
        },
      ],
    },
    {
      path: '/student',
      component: StudentLayout,
      children: [
        {
          path: 'dashboard',
          name: 'student-dashboard',
          meta: { title: 'Tổng quan' },
          component: DashboardStudent,
        },
        {
          path: 'join-class',
          name: 'student-classes',
          meta: { title: 'Tham gia lớp học' },
          component: JoinClass,
        },
        {
          path: 'join-class/:id',
          name: 'student-class-detail',
          meta: { title: 'Chi tiết lớp học' },
          component: ClassDetailStudent,
        },
        {
          path: 'my-sessions',
          name: 'student-sessions',
          meta: { title: 'Ca thi của tôi' },
          component: MySessions,
        },
        {
          path: 'my-sessions/:id',
          name: 'student-session-prepare',
          meta: { title: 'Vào ca thi' },
          component: SessionPrepare,
        },
        {
          path: 'results',
          name: 'student-results',
          meta: { title: 'Kết quả thi' },
          component: Results,
        },
        {
          path: 'results/:id',
          name: 'student-result-detail',
          meta: { title: 'Chi tiết bài thi' },
          component: ResultDetail,
        },
        {
          path: 'knowledge-map',
          name: 'student-knowledge-map',
          meta: { title: 'Bản đồ năng lực' },
          component: StudentKnowledgeMap,
        },
        {
          path: 'reports',
          name: 'student-reports',
          meta: { title: 'Báo cáo & Phản hồi' },
          component: StudentMyReports,
        },
        {
          path: 'profile',
          name: 'student-profile',
          meta: { title: 'Tài khoản' },
          component: Profile,
        },
        {
          path: 'change-password',
          name: 'student-password',
          meta: { title: 'Đổi mật khẩu' },
          component: ChangePassword,
        },
      ],
    },
    {
      path: '/admin',
      component: AdminLayout,
      children: [
        {
          path: 'dashboard',
          name: 'admin-dashboard',
          meta: { title: 'Tổng quan' },
          component: DashboardAdmin,
        },
        {
          path: 'users',
          name: 'admin-users',
          meta: { title: 'Quản lý người dùng' },
          component: UsersManage,
        },
        {
          path: 'announcements',
          name: 'admin-announcements',
          meta: { title: 'Thông báo hệ thống' },
          component: AdminAnnouncements,
        },
        {
          path: 'reports',
          name: 'admin-reports',
          meta: { title: 'Báo cáo học liệu' },
          component: AdminReports,
        },
        {
          path: 'audit-logs',
          name: 'admin-audit-logs',
          meta: { title: 'Giám sát & Nhật ký bảo mật' },
          component: AdminAuditLogs,
        },
        {
          path: 'profile',
          name: 'admin-profile',
          meta: { title: 'Tài khoản quản trị' },
          component: Profile,
        },
      ],
    },
    {
      path: '/student/take-exam/:id',
      name: 'student-take-exam',
      meta: { title: 'Làm bài thi' },
      component: TakeExam,
    },
  ],
})

router.beforeEach(async (to) => {
  const authStore = useAuthStore()
  const publicPages = ['/auth/login', '/auth/register', '/auth/system-admin/login']
  const authRequired = !publicPages.includes(to.path)

  let token = authStore.token
  let user = authStore.user

  // Gọi single-flight /api/auth/refresh khi:
  // 1) Vào route cần xác thực (authRequired === true) mà RAM chưa có phiên (VD: F5), HOẶC
  // 2) Mở tab mới / quay lại tên miền gốc khi trình duyệt đang có dấu hiệu phiên đăng nhập (hasSessionHint === true)
  //    để tự khôi phục phiên từ HttpOnly Cookie và chuyển thẳng vào Dashboard.
  // Khách chưa đăng nhập (hasSessionHint === false) vào /auth/login sẽ KHÔNG gọi refresh -> 0 lỗi 401 thừa.
  const shouldRestoreSession = authRequired || authStore.hasSessionHint()

  if (shouldRestoreSession && (!token || !user)) {
    try {
      const refreshed = await refreshSessionSingleFlight()
      if (refreshed?.token && refreshed?.user) {
        authStore.setAuth(refreshed.user, refreshed.token)
        token = refreshed.token
        user = refreshed.user
      }
    } catch {
      authStore.reset()
      token = null
      user = null
    }
  }

  if (authRequired && !token) {
    return to.path.startsWith('/admin') ? '/auth/system-admin/login' : '/auth/login'
  }

  if (!authRequired && token && user) {
    if (user.role === 'admin') return '/admin/dashboard'
    if (user.role === 'teacher') return '/teacher/dashboard'
    if (user.role === 'student') return '/student/dashboard'
  }

  if (authRequired && user && user.role) {
    const role = user.role
    if (to.path.startsWith('/admin') && role !== 'admin') {
      return role === 'teacher' ? '/teacher/dashboard' : '/student/dashboard'
    }
    if (
      role === 'admin' &&
      user.require2FASetup &&
      !user.two_factor_enabled &&
      to.path.startsWith('/admin') &&
      to.path !== '/admin/profile'
    ) {
      return '/admin/profile?tab=security&force2fa=1'
    }
    if (to.path.startsWith('/teacher') && role !== 'teacher') {
      return role === 'admin' ? '/admin/dashboard' : '/student/dashboard'
    }
    if (to.path.startsWith('/student') && role !== 'student') {
      return role === 'admin' ? '/admin/dashboard' : '/teacher/dashboard'
    }
  }

  document.title = to.meta.title ? `${to.meta.title} | OnlineQuizz` : 'OnlineQuizz'
  return true
})

router.afterEach(() => {
  const scrollArea = document.getElementById('main-scroll-area')
  if (scrollArea) {
    scrollArea.scrollTop = 0
  }
})

export default router
