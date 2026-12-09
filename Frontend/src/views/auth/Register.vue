<template>
  <div
    class="w-full max-w-[440px] bg-white lg:bg-transparent rounded-2xl lg:rounded-none p-5 sm:p-8 lg:p-0 shadow-sm lg:shadow-none border border-slate-200/80 lg:border-none"
  >
    <Teleport to="body">
      <ToastMessage
        v-model="isOpenToastMessage"
        type="success"
        label="Đăng ký thành công"
        content="Vui lòng đăng nhập lại!"
        class="!fixed !top-5 !right-5 !z-[70]"
      />
    </Teleport>

    <div class="relative flex items-center bg-[#F1F5F9] rounded-2xl">
      <div
        class="absolute mx-1 w-[calc(50%-4px)] h-[calc(100%-8px)] rounded-2xl bg-white shadow transition-transform duration-300 ease-out"
        :class="currentRole === 'teacher' ? 'translate-x-full' : 'translate-x-0'"
      ></div>
      <button
        type="button"
        class="text-sm sm:text-base py-2.5 sm:py-3 flex items-center w-1/2 justify-center z-10 font-semibold cursor-pointer"
        @click="currentRole = 'student'"
        :class="currentRole === 'student' ? 'text-[#0369A1]' : 'text-[#536D91]'"
      >
        Học sinh
      </button>
      <button
        type="button"
        class="text-sm sm:text-base py-2.5 sm:py-3 flex items-center w-1/2 justify-center z-10 font-semibold cursor-pointer"
        @click="currentRole = 'teacher'"
        :class="currentRole === 'teacher' ? 'text-[#0369A1]' : 'text-[#536D91]'"
      >
        Giáo viên
      </button>
    </div>
    <div class="w-full">
      <h1 class="mt-6 sm:mt-8 font-semibold text-2xl sm:text-3xl text-[#001e2f]">
        Tạo tài khoản {{ currentRole === 'teacher' ? 'Giáo viên' : 'Học sinh' }}
      </h1>
      <p class="text-sm sm:text-base text-[#334155] mt-1.5 sm:mt-2">
        Hoàn tất thông tin để bắt đầu sử dụng hệ thống.
      </p>
      <div v-if="errorMessage" class="mt-4 p-3 text-sm text-red-600 bg-red-100 rounded-lg">
        {{ errorMessage }}
      </div>
      <form @submit.prevent="handleRegister" autocomplete="off" class="mt-5 sm:mt-6">
        <div class="flex flex-col items-start gap-1.5">
          <label for="fullName" class="font-semibold text-xs text-[#62738B] uppercase"
            >Họ và tên</label
          >
          <Input v-model="fullName" placeholder="Nguyễn Văn A" class="w-full"></Input>
        </div>
        <div class="flex flex-col items-start gap-1.5 mt-3">
          <label for="email" class="font-semibold text-xs text-[#62738B] uppercase">Email</label>
          <Input v-model="email" placeholder="name@edu.vn" class="w-full"></Input>
        </div>
        <div class="flex flex-col items-start gap-1.5 mt-3">
          <label for="password" class="font-semibold text-xs text-[#62738B] uppercase"
            >Mật khẩu</label
          >
          <Input
            v-model="password"
            placeholder="Ít nhất 8 ký tự gồm chữ và số"
            variant="password"
            type="password"
            class="w-full"
          ></Input>
          <PasswordStrengthMeter :password="password" :role="currentRole || 'student'" />
        </div>
        <div class="flex flex-col items-start gap-1.5 mt-3">
          <label for="confirmPassword" class="font-semibold text-xs text-[#62738B] uppercase"
            >Xác nhận mật khẩu</label
          >
          <Input
            v-model="confirmPassword"
            placeholder="••••••••"
            variant="password"
            type="password"
            class="w-full"
          ></Input>
        </div>

        <button
          :disabled="isLoading"
          class="flex items-center justify-center gap-1 w-full mt-6 py-3.5 rounded-xl text-white font-semibold bg-[#0369A1] hover:bg-[#005380] transition-colors duration-300 disabled:opacity-50 disabled:cursor-not-allowed"
          type="submit"
        >
          {{ isLoading ? 'Đang xử lý...' : 'Tạo tài khoản' }}
          <Icon :name="isLoading ? 'loading' : 'arrow-right'" color="white" size="22" />
        </button>
      </form>
      <div class="mt-5 flex justify-center items-center gap-2 text-sm">
        <span>Đã có tài khoản? </span>
        <router-link to="/auth/login" class="text-[#0369A1] font-semibold"
          >Đăng nhập ngay</router-link
        >
      </div>
      <div class="mt-5 text-[#9298a0] uppercase text-xs tracking-widest text-center">
        Nền tảng thi trực tuyến
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import Icon from '@/components/custom/Icon.vue'
import Input from '@/components/custom/Input.vue'
import PasswordStrengthMeter from '@/components/custom/PasswordStrengthMeter.vue'
import ToastMessage from '@/components/custom/ToastMessage.vue'
import { validatePasswordByRole } from '@/utils/passwordPolicy'
import { type Ref, inject, ref, watch } from 'vue'
import { registerApi } from '@/api/auth.api'
import { useRouter } from 'vue-router'

const router = useRouter()

const fullName = ref('')
const email = ref('')
const password = ref('')
const confirmPassword = ref('')
const isLoading = ref(false)
const errorMessage = ref('')
const currentRole = inject<Ref<'student' | 'teacher'>>('authrole')
const isOpenToastMessage = ref(false)

if (currentRole) {
  watch(currentRole, () => {
    fullName.value = ''
    email.value = ''
    password.value = ''
    confirmPassword.value = ''
    errorMessage.value = ''
  })
}

const handleRegister = async () => {
  const pwdError = validatePasswordByRole(password.value, currentRole?.value || 'student')
  if (pwdError) {
    errorMessage.value = pwdError
    return
  }
  if (password.value !== confirmPassword.value) {
    errorMessage.value = 'Mật khẩu xác nhận không khớp. Vui lòng nhập lại'
    return
  }
  isLoading.value = true
  errorMessage.value = ''

  try {
    await registerApi(email.value, password.value, fullName.value, currentRole?.value || 'student')
    isOpenToastMessage.value = true
    router.push('/auth/login')
  } catch (error: any) {
    errorMessage.value = error.message
  } finally {
    isLoading.value = false
  }
}
</script>
