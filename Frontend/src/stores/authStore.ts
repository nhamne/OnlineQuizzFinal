import { defineStore } from "pinia";

import { computed, ref } from 'vue';
import { resetSessionRefreshState } from '@/api/sessionRefresh';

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

const SESSION_HINT_KEY = 'oq_session_hint';

const purgeLegacyAuthStorage = () => {
    try {
        localStorage.removeItem('user');
        localStorage.removeItem('token');
        sessionStorage.removeItem('user');
        sessionStorage.removeItem('token');
    } catch {
        // Bỏ qua nếu trình duyệt chặn truy cập Web Storage
    }
};

const writeSessionHint = (active: boolean) => {
    try {
        if (active) {
            localStorage.setItem(SESSION_HINT_KEY, '1');
        } else {
            localStorage.removeItem(SESSION_HINT_KEY);
        }
    } catch {
        // Bỏ qua nếu trình duyệt chặn truy cập Web Storage
    }
};

const readSessionHint = (): boolean => {
    try {
        return localStorage.getItem(SESSION_HINT_KEY) === '1';
    } catch {
        return false;
    }
};

//khởi tạo store có mã định danh id là user_store
export const useAuthStore = defineStore('user_store', () => {
    // Xóa sạch token/user cũ nếu từng tồn tại trong Web Storage; giữ Access Token & thông tin phiên thuần in-memory
    // và khôi phục an toàn sau mỗi lần tải lại trang / mở tab mới bằng HttpOnly Cookie refreshToken
    purgeLegacyAuthStorage();

    const user = ref<UserData | null>(null);
    const token = ref<string | null>(null);

    // khởi tạo action (giữ tham số rememberMe để tương thích chữ ký hàm; thời hạn cookie do Backend HttpOnly quản lý)
    const setAuth = (newUser: UserData, newtoken: string, _rememberMe = true) => {
        user.value = newUser;
        token.value = newtoken;
        resetSessionRefreshState();
        purgeLegacyAuthStorage();
        writeSessionHint(true);
    }

    const setToken = (newToken: string) => {
        token.value = newToken;
    }

    const updateUser = (partial: Partial<UserData>) => {
        if (!user.value) return;
        user.value = { ...user.value, ...partial };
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
        purgeLegacyAuthStorage();
        writeSessionHint(false);
        try {
            localStorage.removeItem('remembered_email');
        } catch {
            // ignore
        }
    }

    const hasSessionHint = () => readSessionHint();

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
        hasSessionHint,
        triggerAccountLocked,
        closeAccountLockedModal,
        isLoggedIn,
    }
})