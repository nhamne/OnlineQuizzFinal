<template>
  <Popup
    v-model="isOpen"
    width="660px"
    icon="check-shield"
    title="Điều khoản sử dụng & Chính sách bảo mật"
    desc="Quy định an toàn thông tin và trách nhiệm người dùng trên hệ thống OnlineQuizz"
    @cancel="handleClose"
  >
    <template #custom-body>
      <div class="px-5 py-4 sm:px-6 sm:py-5 overflow-y-auto max-h-[62vh] space-y-4 text-xs sm:text-sm text-slate-700 leading-relaxed custom-scrollbar">
        <div class="p-3.5 rounded-xl bg-sky-50 border border-sky-200 text-sky-900 text-xs sm:text-sm">
          Việc tạo tài khoản và truy cập nền tảng <strong>OnlineQuizz</strong> đồng nghĩa với việc bạn cam kết tuân thủ đầy đủ các điều khoản sử dụng và tiêu chuẩn bảo mật thông tin dưới đây.
        </div>

        <section class="space-y-1.5">
          <h4 class="font-bold text-slate-900 flex items-center gap-2">
            <span class="w-6 h-6 rounded-lg bg-primary/10 text-primary text-xs font-bold inline-flex items-center justify-center shrink-0">1</span>
            <span>Chính sách Mật khẩu & Bảo vệ Tài khoản</span>
          </h4>
          <ul class="list-disc pl-8 space-y-1 text-slate-600">
            <li>
              Tất cả tài khoản (Học sinh, Giáo viên, Quản trị viên) bắt buộc đặt mật khẩu mạnh <strong>tối thiểu 12 ký tự</strong>, bao gồm chữ in hoa (<code>A-Z</code>), chữ thường (<code>a-z</code>), chữ số (<code>0-9</code>) và ký tự đặc biệt (<code>!@#$...</code>).
            </li>
            <li>
              Không được tái sử dụng mật khẩu hiện tại hoặc <strong>5 mật khẩu gần nhất</strong>; người dùng tự chịu trách nhiệm bảo mật thông tin đăng nhập cá nhân.
            </li>
            <li>
              Hệ thống tự động <strong>khóa tạm 15 phút</strong> nếu nhập sai mật khẩu liên tiếp quá 5 lần để chống tấn công dò mật khẩu (Brute-force), đồng thời khuyến khích bật xác thực 2 lớp (2FA – Google Authenticator).
            </li>
          </ul>
        </section>

        <section class="space-y-1.5">
          <h4 class="font-bold text-slate-900 flex items-center gap-2">
            <span class="w-6 h-6 rounded-lg bg-primary/10 text-primary text-xs font-bold inline-flex items-center justify-center shrink-0">2</span>
            <span>Phân quyền Truy cập (RBAC) & An toàn Hệ thống</span>
          </h4>
          <ul class="list-disc pl-8 space-y-1 text-slate-600">
            <li>
              Mọi kết nối đều được mã hóa qua HTTPS/TLS; mật khẩu được băm một chiều bằng thuật toán <code>bcrypt</code>, tuyệt đối không lưu ở dạng văn bản thuần.
            </li>
            <li>
              Người dùng chỉ được phép truy cập đúng phạm vi vai trò và dữ liệu thuộc quyền sở hữu của mình. Nghiêm cấm mọi hành vi can thiệp API trái phép, sử dụng bot/script tự động, tấn công SQL Injection, XSS hoặc làm gián đoạn dịch vụ.
            </li>
          </ul>
        </section>

        <section class="space-y-1.5">
          <h4 class="font-bold text-slate-900 flex items-center gap-2">
            <span class="w-6 h-6 rounded-lg bg-primary/10 text-primary text-xs font-bold inline-flex items-center justify-center shrink-0">3</span>
            <span>Quy chế Trung thực Học thuật & Giám sát Phòng thi</span>
          </h4>
          <ul class="list-disc pl-8 space-y-1 text-slate-600">
            <li>
              Trong suốt thời gian làm bài thi, hệ thống ghi nhận nhật ký toàn vẹn theo thời gian thực (chuyển tab, rời khỏi cửa sổ thi, thu nhỏ/chia đôi màn hình, sử dụng phím tắt công cụ nhà phát triển).
            </li>
            <li>
              Thí sinh vi phạm vượt quá số lần cảnh báo cho phép sẽ bị hệ thống tự động thu bài hoặc bị giáo viên coi thi đình chỉ theo quy chế ca thi.
            </li>
          </ul>
        </section>

        <section class="space-y-1.5">
          <h4 class="font-bold text-slate-900 flex items-center gap-2">
            <span class="w-6 h-6 rounded-lg bg-primary/10 text-primary text-xs font-bold inline-flex items-center justify-center shrink-0">4</span>
            <span>Quyền Riêng tư, Nhật ký Giám sát & Xử lý Vi phạm</span>
          </h4>
          <ul class="list-disc pl-8 space-y-1 text-slate-600">
            <li>
              Thông tin cá nhân, ngân hàng câu hỏi và kết quả bài thi chỉ được sử dụng cho mục đích dạy – học – đánh giá năng lực trên hệ thống, không cung cấp cho bên thứ ba trái phép.
            </li>
            <li>
              Các hoạt động đăng nhập, thay đổi bảo mật và cảnh báo từ Tường lửa ứng dụng (WAF) được ghi vào nhật ký bảo mật (<code>audit_logs</code>). Quản trị viên có quyền <strong>khóa và thu hồi phiên đăng nhập tức thì (real-time)</strong> đối với tài khoản vi phạm chính sách.
            </li>
          </ul>
        </section>
      </div>
    </template>

    <template #custom-footer>
      <Button
        variant="secondary"
        class="w-full sm:w-auto cursor-pointer justify-center"
        @click="handleClose"
      >
        Đóng
      </Button>
      <Button
        v-if="!readonly"
        variant="primary"
        icon="check-circle"
        class="w-full sm:w-auto cursor-pointer justify-center"
        @click="handleAgree"
      >
        Tôi đã đọc và đồng ý tuân thủ
      </Button>
    </template>
  </Popup>
</template>

<script setup lang="ts">
import Button from './Button.vue'
import Popup from './Popup.vue'

withDefaults(
  defineProps<{
    readonly?: boolean
  }>(),
  {
    readonly: false,
  },
)

const isOpen = defineModel<boolean>({ default: false })
const emit = defineEmits<{
  (e: 'agree'): void
}>()

const handleClose = () => {
  isOpen.value = false
}

const handleAgree = () => {
  emit('agree')
  isOpen.value = false
}
</script>
