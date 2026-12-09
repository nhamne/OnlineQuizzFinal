import { defineStore } from "pinia";

import { computed, ref } from 'vue';

// định nghĩa kiểu dữ liệu (typescript)
export interface UserData {
    id: number;
    email: string;
    role: string;
    first_name: string;
    last_name: string;
    avatar_url?: string | null;
    cover_url?: string | null;
    two_factor_enabled?: boolean;
    password_changed_at?: string | null;
    daysSincePasswordChange?: number;
    passwordExpiredWarning?: boolean;
    require2FASetup?: boolean;
    weakPasswordWarning?: boolean;
    weakPasswordIssues?: string[];
}

//khởi tạo store có mã định danh id là user_store
export const useAuthStore = defineStore('user_store', () => {
    const getStoredUser = (): UserData | null => {
        const raw = localStorage.getItem('user') || sessionStorage.getItem('user');
        if (!raw) return null;
        try {
            return JSON.parse(raw);
        } catch {
            return null;
        }
    };

    const getStoredToken = (): string | null => {
        return localStorage.getItem('token') || sessionStorage.getItem('token') || null;
    };

    // khởi tạo state (hỗ trợ cả localStorage khi ghi nhớ đăng nhập và sessionStorage khi không ghi nhớ)
    const user = ref<UserData | null>(getStoredUser());
    const token = ref<string | null>(getStoredToken());

    // khởi tạo action
    const setAuth = (newUser: UserData, newtoken: string, rememberMe = true) => {
        user.value = newUser;
        token.value = newtoken;
        const targetStorage = rememberMe ? localStorage : sessionStorage;
        const otherStorage = rememberMe ? sessionStorage : localStorage;

        otherStorage.removeItem('user');
        otherStorage.removeItem('token');

        targetStorage.setItem('user', JSON.stringify(newUser));
        targetStorage.setItem('token', newtoken);
    }

    const setToken = (newToken: string) => {
        token.value = newToken;
        if (localStorage.getItem('token') !== null) {
            localStorage.setItem('token', newToken);
        } else {
            sessionStorage.setItem('token', newToken);
        }
    }

    const updateUser = (partial: Partial<UserData>) => {
        if (!user.value) return;
        const nextUser: UserData = { ...user.value, ...partial };
        user.value = nextUser;
        if (localStorage.getItem('user') !== null) {
            localStorage.setItem('user', JSON.stringify(nextUser));
        } else if (sessionStorage.getItem('user') !== null) {
            sessionStorage.setItem('user', JSON.stringify(nextUser));
        }
    }

    // trạng thái hộp thoại cảnh báo khi bị quản trị viên khóa tài khoản real-time
    const accountLockedModal = ref<{
        isOpen: boolean;
        message: string;
        redirectPath: string;
    }>({
        isOpen: false,
        message: '',
        redirectPath: '/auth/login',
    });

    // hàm xử lý đăng xuất
    const reset = () => {
        user.value = null;
        token.value = null;
        localStorage.removeItem('user');
        localStorage.removeItem('token');
        localStorage.removeItem('remembered_email');
        sessionStorage.removeItem('user');
        sessionStorage.removeItem('token');
    }

    const triggerAccountLocked = (message?: string): number | null => {
        if (accountLockedModal.value.isOpen) return null;
        const lockedUserId = user.value?.id ?? null;
        const redirectPath =
            user.value?.role === 'admin' ? '/auth/system-admin/login' : '/auth/login';

        accountLockedModal.value = {
            isOpen: true,
            message:
                message ||
                'Tài khoản của bạn đã bị quản trị viên khóa. Bạn không thể tiếp tục sử dụng hệ thống và phiên đăng nhập sẽ tự động đăng xuất.',
            redirectPath,
        };

        // Xóa ngay thông tin xác thực cục bộ để không thể thao tác thêm hoặc F5 bỏ qua
        reset();
        return lockedUserId;
    }

    const closeAccountLockedModal = () => {
        accountLockedModal.value.isOpen = false;
    }

    // khởi tạo getter
    const isLoggedIn = computed(() => {
        return token.value !== null;
    });
    return {
        user,
        token,
        accountLockedModal,
        setAuth,
        setToken,
        updateUser,
        reset,
        triggerAccountLocked,
        closeAccountLockedModal,
        isLoggedIn,
    }
})