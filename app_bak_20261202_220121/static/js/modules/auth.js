import { fetchAPI } from './api.js';

export let state = {
    isLoggedIn: false,
    currentRole: 'CHAPTER_PIC',
    currentChapter: 'Jakarta',
    assignedChapters: [],
    currentUserFullName: '',
    currentUserEmail: ''
};

export function isAdminRole() {
    return state.currentRole === 'ADMIN' || state.currentRole === 'UserRole.ADMIN';
}

export function isNvpRole() {
    return state.currentRole === 'NVP' || state.currentRole === 'UserRole.NVP';
}

export function isNbodRole() {
    const r = (state.currentRole || localStorage.getItem('jci_role') || '').toUpperCase();
    return r === 'NBOD' || r === 'USERROLE.NBOD';
}

export function isReadOnlyObserverRole() {
    return isNvpRole() || isNbodRole();
}

function showRegisterSuccessPopup(message, { fullName, email, roleLabel }) {
    document.getElementById('registerSuccessPopupModal')?.remove();

    const modal = document.createElement('div');
    modal.id = 'registerSuccessPopupModal';
    modal.className = 'fixed inset-0 z-[100] bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4';
    modal.innerHTML = `
        <div class="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-md w-full p-6 space-y-4 text-left animate-[fadeIn_0.15s_ease-out]">
            <div class="flex items-start gap-3.5">
                <div class="w-11 h-11 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center text-lg shrink-0">
                    <i class="fa-solid fa-circle-check"></i>
                </div>
                <div>
                    <span class="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-extrabold uppercase">
                        Registrasi Terkirim
                    </span>
                    <h3 class="text-base font-extrabold text-slate-900 mt-1">Pendaftaran Akun Berhasil!</h3>
                </div>
            </div>

            <p class="text-xs text-slate-600 leading-relaxed">
                ${message || 'Akun Anda berhasil didaftarkan dan sedang menunggu persetujuan dari National Evaluator Desk.'}
            </p>

            <div class="bg-slate-50 border border-slate-200 rounded-2xl p-3 space-y-1.5 text-xs">
                <div class="flex justify-between gap-2">
                    <span class="text-slate-400 font-semibold">Nama</span>
                    <span class="font-extrabold text-slate-800">${fullName || '-'}</span>
                </div>
                <div class="flex justify-between gap-2">
                    <span class="text-slate-400 font-semibold">Email</span>
                    <span class="font-bold text-slate-800">${email || '-'}</span>
                </div>
                <div class="flex justify-between gap-2">
                    <span class="text-slate-400 font-semibold">Role</span>
                    <span class="font-extrabold text-jci-blue">${roleLabel || '-'}</span>
                </div>
            </div>

            <button type="button" id="btnCloseRegSuccessModal"
                class="w-full py-2.5 bg-jci-blue hover:bg-jci-navy text-white font-extrabold rounded-xl text-xs shadow-sm transition cursor-pointer">
                Lanjut ke Halaman Login
            </button>
        </div>
    `;

    document.body.appendChild(modal);

    document.getElementById('btnCloseRegSuccessModal')?.addEventListener('click', () => {
        modal.remove();
        switchLandingForm('login');
        const loginEmailEl = document.getElementById('lEmail');
        if (loginEmailEl && email) loginEmailEl.value = email;
    });
}

export function checkAuthSession(onSuccess) {
    if (window.loadChapters) window.loadChapters();

    const savedChapter = localStorage.getItem('jci_chapter');
    const savedRole = localStorage.getItem('jci_role');
    const savedEmail = localStorage.getItem('jci_email');
    const savedName = localStorage.getItem('jci_name');
    const savedAssigned = localStorage.getItem('jci_assigned_chapters');

    if (savedEmail && savedRole) {
        state.isLoggedIn = true;
        state.currentRole = savedRole;
        state.currentUserEmail = savedEmail;
        state.currentUserFullName = savedName || savedEmail;

        try {
            state.assignedChapters = savedAssigned ? JSON.parse(savedAssigned) : [];
        } catch (e) {
            state.assignedChapters = [];
        }

        if (isNvpRole()) {
            if (savedChapter && state.assignedChapters.some(c => c.toLowerCase().includes(savedChapter.replace(/^JCI\s+/i, '').toLowerCase()))) {
                state.currentChapter = savedChapter;
            } else if (state.assignedChapters.length > 0) {
                state.currentChapter = state.assignedChapters[0];
            }
        } else if (savedChapter && !isAdminRole() && !isNbodRole()) {
            state.currentChapter = savedChapter;
        } else if (savedChapter) {
            state.currentChapter = savedChapter;
        }

        document.getElementById('landingLoginScreen')?.classList.add('hidden');

        updateHeaderUserDisplay();
        applyRolePermissions();
        if (onSuccess) {
            onSuccess({
                name: state.currentUserFullName,
                role: state.currentRole,
                is_evaluator: isAdminRole()
            });
        }
    } else {
        state.isLoggedIn = false;
        document.getElementById('landingLoginScreen')?.classList.remove('hidden');
    }
}

function updateHeaderUserDisplay() {
    const nameEl = document.getElementById('headerUserName');
    const roleEl = document.getElementById('headerUserRole');
    const label = document.getElementById('headerUserLabel');

    let formattedRole = `Chapter PIC (${state.currentChapter})`;
    if (isAdminRole()) formattedRole = 'National Root Evaluator (Admin)';
    else if (isNvpRole()) formattedRole = `National Vice President (${state.assignedChapters.length} Chapters)`;
    else if (isNbodRole()) formattedRole = 'National Board of Directors (Read-Only)';

    if (nameEl) nameEl.textContent = state.currentUserFullName;
    if (roleEl) roleEl.textContent = formattedRole;
    if (label) {
        if (isAdminRole()) label.textContent = `${state.currentUserFullName} (Admin)`;
        else if (isNvpRole()) label.textContent = `${state.currentUserFullName} (NVP)`;
        else if (isNbodRole()) label.textContent = `${state.currentUserFullName} (NBOD)`;
        else label.textContent = `${state.currentUserFullName} (${state.currentChapter})`;
    }
}

export function applyRolePermissions() {
    const headerSelectWrapper = document.getElementById('headerChapterSelectWrapper');
    const tabEvaluatorBtn = document.getElementById('tabBtn-evaluator');
    const adminPendingCard = document.getElementById('adminPendingUsersCard');
    const evaluatorNavBtn = document.getElementById('evaluatorNavBtn');
    const evaluatorDrawerBtn = document.getElementById('evaluatorDrawerBtn');
    const evaluatorSidebarMenu = document.getElementById('evaluatorSidebarMenu');
    const mobileEvaluatorDrawerSection = document.getElementById('mobileEvaluatorDrawerSection');

    const admin = isAdminRole();
    const nvp = isNvpRole();
    const nbod = isNbodRole();

    if (admin) {
        if (headerSelectWrapper) headerSelectWrapper.classList.remove('hidden');
        if (tabEvaluatorBtn) tabEvaluatorBtn.classList.remove('hidden');
        if (evaluatorNavBtn) evaluatorNavBtn.classList.add('hidden');
        if (evaluatorDrawerBtn) evaluatorDrawerBtn.classList.add('hidden');
        if (evaluatorSidebarMenu) evaluatorSidebarMenu.classList.remove('hidden');
        if (mobileEvaluatorDrawerSection) mobileEvaluatorDrawerSection.classList.remove('hidden');

        if (adminPendingCard) {
            adminPendingCard.classList.remove('hidden');
            if (window.loadPendingUsers) window.loadPendingUsers();
        }

        const roleBanner = document.getElementById('roleAlertBanner');
        if (roleBanner) roleBanner.className = "mb-6 p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 flex items-start justify-between shadow-sm";

        const bannerTitle = document.getElementById('roleBannerTitle');
        if (bannerTitle) bannerTitle.textContent = "Active Mode: National Admin / Evaluator Desk";

        const bannerDesc = document.getElementById('roleBannerDesc');
        if (bannerDesc) bannerDesc.innerHTML = `You have full verification privileges. Audit chapter submissions, edit standards, and manage national chapter roster.`;

        const roleTag = document.getElementById('roleTag');
        if (roleTag) roleTag.textContent = "Admin Mode";
    } else if (nvp) {
        if (headerSelectWrapper) headerSelectWrapper.classList.remove('hidden');
        if (tabEvaluatorBtn) tabEvaluatorBtn.classList.add('hidden');
        if (evaluatorNavBtn) evaluatorNavBtn.classList.add('hidden');
        if (evaluatorDrawerBtn) evaluatorDrawerBtn.classList.add('hidden');
        if (evaluatorSidebarMenu) evaluatorSidebarMenu.classList.add('hidden');
        if (mobileEvaluatorDrawerSection) mobileEvaluatorDrawerSection.classList.add('hidden');
        if (adminPendingCard) adminPendingCard.classList.add('hidden');

        const roleBanner = document.getElementById('roleAlertBanner');
        if (roleBanner) roleBanner.className = "mb-6 p-4 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-950 flex items-start justify-between shadow-sm";

        const bannerTitle = document.getElementById('roleBannerTitle');
        if (bannerTitle) bannerTitle.textContent = `Active Mode: NVP Reviewer — Read-Only (${state.currentChapter})`;

        const bannerDesc = document.getElementById('roleBannerDesc');
        if (bannerDesc) {
            const listStr = state.assignedChapters.length ? state.assignedChapters.join(', ') : state.currentChapter;
            bannerDesc.innerHTML = `Anda sedang meninjau progres chapter binaan Anda (<strong>${listStr}</strong>) dalam mode <strong>Read-Only</strong>. Gunakan pemilih chapter di pojok kanan atas untuk berpindah chapter.`;
        }

        const roleTag = document.getElementById('roleTag');
        if (roleTag) roleTag.textContent = "NVP Read-Only";

        const activeTab = document.querySelector('.tab-content:not(.hidden)');
        if (activeTab && activeTab.id === 'tab-evaluator') {
            if (window.switchTab) window.switchTab('dashboard');
        }
    } else if (nbod) {
        if (headerSelectWrapper) headerSelectWrapper.classList.remove('hidden');
        if (tabEvaluatorBtn) tabEvaluatorBtn.classList.add('hidden');
        if (evaluatorNavBtn) evaluatorNavBtn.classList.add('hidden');
        if (evaluatorDrawerBtn) evaluatorDrawerBtn.classList.add('hidden');
        if (evaluatorSidebarMenu) evaluatorSidebarMenu.classList.add('hidden');
        if (mobileEvaluatorDrawerSection) mobileEvaluatorDrawerSection.classList.add('hidden');
        if (adminPendingCard) adminPendingCard.classList.add('hidden');

        const roleBanner = document.getElementById('roleAlertBanner');
        if (roleBanner) roleBanner.className = "mb-6 p-4 rounded-xl bg-sky-50 border border-sky-200 text-sky-950 flex items-start justify-between shadow-sm";

        const bannerTitle = document.getElementById('roleBannerTitle');
        if (bannerTitle) bannerTitle.textContent = `Active Mode: NBOD National Observer — Read-Only (${state.currentChapter})`;

        const bannerDesc = document.getElementById('roleBannerDesc');
        if (bannerDesc) {
            bannerDesc.innerHTML = `Anda memiliki akses pantau progres dan laporan <strong>seluruh chapter</strong> dalam mode <strong>Read-Only</strong>. Pilih chapter mana pun pada dropdown di header untuk melihat detailnya.`;
        }

        const roleTag = document.getElementById('roleTag');
        if (roleTag) roleTag.textContent = "NBOD Read-Only";

        const activeTab = document.querySelector('.tab-content:not(.hidden)');
        if (activeTab && activeTab.id === 'tab-evaluator') {
            if (window.switchTab) window.switchTab('dashboard');
        }
    } else {
        if (headerSelectWrapper) headerSelectWrapper.classList.add('hidden');
        if (tabEvaluatorBtn) tabEvaluatorBtn.classList.add('hidden');
        if (evaluatorNavBtn) evaluatorNavBtn.classList.add('hidden');
        if (evaluatorDrawerBtn) evaluatorDrawerBtn.classList.add('hidden');
        if (evaluatorSidebarMenu) evaluatorSidebarMenu.classList.add('hidden');
        if (mobileEvaluatorDrawerSection) mobileEvaluatorDrawerSection.classList.add('hidden');
        if (adminPendingCard) adminPendingCard.classList.add('hidden');

        const roleBanner = document.getElementById('roleAlertBanner');
        if (roleBanner) roleBanner.className = "mb-6 p-4 rounded-xl bg-blue-50 border border-blue-200 text-blue-900 flex items-start justify-between shadow-sm";

        const bannerTitle = document.getElementById('roleBannerTitle');
        if (bannerTitle) bannerTitle.textContent = `Active Mode: Chapter PIC (${state.currentChapter})`;

        const bannerDesc = document.getElementById('roleBannerDesc');
        if (bannerDesc) bannerDesc.innerHTML = `You are managing standard entries for <strong>${state.currentChapter}</strong>. Submit standard evidence files and track progress.`;

        const roleTag = document.getElementById('roleTag');
        if (roleTag) roleTag.textContent = "PIC Mode";

        const activeTab = document.querySelector('.tab-content:not(.hidden)');
        if (activeTab && activeTab.id === 'tab-evaluator') {
            if (window.switchTab) window.switchTab('dashboard');
        }
    }

    if (typeof window.applyReadOnlyModeForNVP === 'function') {
        window.applyReadOnlyModeForNVP();
    }
}

export function switchLandingForm(view) {
    document.getElementById('loginAlert')?.classList.add('hidden');
    document.getElementById('landingLoginForm')?.classList.add('hidden');
    document.getElementById('landingRegisterForm')?.classList.add('hidden');
    document.getElementById('landingForgotForm')?.classList.add('hidden');
    document.getElementById('landingResetForm')?.classList.add('hidden');

    if (view === 'login') document.getElementById('landingLoginForm')?.classList.remove('hidden');
    if (view === 'register') {
        if (window.loadChapters) window.loadChapters();
        const checkedRole = document.querySelector('input[name="regRoleType"]:checked')?.value || 'CHAPTER_USER';
        toggleRegisterRoleMode(checkedRole);
        document.getElementById('landingRegisterForm')?.classList.remove('hidden');
    }
    if (view === 'forgot') document.getElementById('landingForgotForm')?.classList.remove('hidden');
    if (view === 'reset') document.getElementById('landingResetForm')?.classList.remove('hidden');
}

export function showLoginAlert(message, type = 'error') {
    const alertBox = document.getElementById('loginAlert');
    const alertText = document.getElementById('loginAlertText');
    const alertIcon = document.getElementById('loginAlertIcon');
    if (!alertBox || !alertText || !alertIcon) return;

    alertBox.classList.remove('hidden', 'bg-rose-50', 'text-rose-700', 'border', 'border-rose-200', 'bg-emerald-50', 'text-emerald-700', 'border-emerald-200');

    if (type === 'error') {
        alertBox.classList.add('bg-rose-50', 'text-rose-700', 'border', 'border-rose-200');
        alertIcon.className = "fa-solid fa-circle-exclamation text-rose-500 text-sm";
    } else {
        alertBox.classList.add('bg-emerald-50', 'text-emerald-700', 'border', 'border-emerald-200');
        alertIcon.className = "fa-solid fa-circle-check text-emerald-500 text-sm";
    }

    alertText.textContent = typeof message === 'object' ? (message.detail || JSON.stringify(message)) : message;
}

export async function handleAuthLogin(e) {
    if (e) e.preventDefault();
    const btn = document.getElementById('btnLoginSubmit');
    const alertBox = document.getElementById('loginAlert');
    if (alertBox) alertBox.classList.add('hidden');

    if (btn) {
        btn.disabled = true;
        btn.innerHTML = `<i class="fa-solid fa-circle-notch animate-spin"></i> <span>Verifying...</span>`;
    }

    const email = document.getElementById('lEmail').value.trim();
    const password = document.getElementById('lPassword').value;

    try {
        const res = await fetchAPI('/auth/login', {
            method: 'POST',
            body: JSON.stringify({ email, password })
        });

        const rawText = await res.text();
        let result = {};
        try {
            result = rawText ? JSON.parse(rawText) : {};
        } catch {
            throw { detail: rawText.slice(0, 140) || `HTTP ${res.status}` };
        }
        if (!res.ok) throw result;

        showLoginAlert("Login Berhasil! Mengarahkan...", "success");

        state.isLoggedIn = true;
        state.currentRole = result.role;
        state.currentUserEmail = result.email || email;
        state.currentUserFullName = result.full_name || state.currentUserEmail;
        state.assignedChapters = Array.isArray(result.assigned_chapters) ? result.assigned_chapters : [];

        if (isNvpRole() && state.assignedChapters.length > 0) {
            state.currentChapter = state.assignedChapters[0];
        } else if (result.chapter_name && !isAdminRole() && !isNbodRole()) {
            state.currentChapter = result.chapter_name;
        } else if (!state.currentChapter) {
            state.currentChapter = 'Jakarta';
        }

        if (result.access_token) {
            localStorage.setItem('jci_token', result.access_token);
        }
        localStorage.setItem('jci_email', state.currentUserEmail);
        localStorage.setItem('jci_name', state.currentUserFullName);
        localStorage.setItem('jci_role', state.currentRole);
        localStorage.setItem('jci_chapter', state.currentChapter);
        localStorage.setItem('jci_assigned_chapters', JSON.stringify(state.assignedChapters));

        setTimeout(() => {
            document.getElementById('landingLoginScreen')?.classList.add('hidden');

            updateHeaderUserDisplay();
            applyRolePermissions();
            if (window.loadData) window.loadData();
        }, 500);

    } catch (err) {
        let errorMsg = "Email atau password salah";
        if (typeof err === 'string') errorMsg = err;
        else if (err && typeof err.detail === 'string') errorMsg = err.detail;

        showLoginAlert(errorMsg, "error");
    } finally {
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = `<span>Sign In to Portal</span>`;
        }
    }
}

export async function handleAuthRegister(e) {
    if (e) e.preventDefault();
    const submitBtn = document.getElementById('btnRegSubmit');
    const roleVal = document.querySelector('input[name="regRoleType"]:checked')?.value || 'CHAPTER_USER';
    const fullName = document.getElementById('lRegFullName').value.trim();
    const email = document.getElementById('lRegEmail').value.trim();
    const password = document.getElementById('lRegPassword').value;

    const payload = {
        full_name: fullName,
        email,
        password,
        role: roleVal
    };

    let roleLabel = 'Chapter PIC';

    if (roleVal === 'NVP') {
        roleLabel = 'NVP';
        const selectedChaps = Array.from(document.querySelectorAll('input[name="nvpChapterItem"]:checked')).map(el => el.value);
        if (!selectedChaps.length) {
            showLoginAlert("Silakan centang minimal 1 Chapter binaan untuk NVP.", "error");
            return;
        }
        payload.assigned_chapters = selectedChaps;
        payload.chapter_name = selectedChaps[0];
    } else if (roleVal === 'NBOD') {
        roleLabel = 'NBOD (Read-Only All Chapters)';
        const nbodPos = document.getElementById('lRegNbodPosition')?.value.trim() || 'National Board Director';
        payload.nbod_position = nbodPos;
        payload.chapter_name = null;
    } else {
        const chapter = document.getElementById('lRegChapterSelect').value;
        if (!chapter) {
            showLoginAlert("Silakan pilih Assigned Chapter terlebih dahulu.", "error");
            return;
        }
        payload.chapter_name = chapter;
        roleLabel = `Chapter PIC (${chapter})`;
    }

    const origBtnHtml = submitBtn ? submitBtn.innerHTML : '';
    if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.innerHTML = `<i class="fa-solid fa-circle-notch animate-spin mr-1"></i> Submitting...`;
    }

    try {
        const res = await fetchAPI('/auth/register', {
            method: 'POST',
            body: JSON.stringify(payload)
        });

        const rawText = await res.text();
        let result = {};
        try {
            result = rawText ? JSON.parse(rawText) : {};
        } catch {
            throw new Error(rawText.slice(0, 140) || `Server Error (HTTP ${res.status})`);
        }
        if (!res.ok) throw new Error(result.detail || "Registrasi Gagal");

        document.getElementById('landingRegisterForm')?.reset();
        toggleRegisterRoleMode('CHAPTER_USER');
        showRegisterSuccessPopup(result.message, { fullName, email, roleLabel });
    } catch (err) {
        showLoginAlert(err.message, "error");
    } finally {
        if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.innerHTML = origBtnHtml;
        }
    }
}

export async function handleAuthForgotPassword(e) {
    if (e) e.preventDefault();
    const email = document.getElementById('lForgotEmail').value.trim();

    try {
        const res = await fetchAPI('/auth/forgot-password', {
            method: 'POST',
            body: JSON.stringify({ email })
        });
        const result = await res.json();
        if (!res.ok) throw new Error(result.detail || "Gagal mengirim OTP");

        showLoginAlert(result.message, "success");
        document.getElementById('lResetEmail').value = email;
        switchLandingForm('reset');
    } catch (err) {
        showLoginAlert(err.message, "error");
    }
}

export async function handleAuthResetPassword(e) {
    if (e) e.preventDefault();
    const email = document.getElementById('lResetEmail').value.trim();
    const code = document.getElementById('lResetCode').value.trim();
    const new_password = document.getElementById('lResetNewPassword').value;

    try {
        const res = await fetchAPI('/auth/reset-password', {
            method: 'POST',
            body: JSON.stringify({ email, code, new_password })
        });
        const result = await res.json();
        if (!res.ok) throw new Error(result.detail || "Gagal memperbarui password");

        showLoginAlert(result.message, "success");
        switchLandingForm('login');
    } catch (err) {
        showLoginAlert(err.message, "error");
    }
}

export function handleLogout() {
    localStorage.removeItem('jci_token');
    localStorage.removeItem('jci_user');
    localStorage.removeItem('jci_email');
    localStorage.removeItem('jci_name');
    localStorage.removeItem('jci_role');
    localStorage.removeItem('jci_assigned_chapters');
    localStorage.removeItem('jci_active_main_tab');
    localStorage.removeItem('jci_evaluator_active_subtab');
    if (typeof window.resetTabCache === 'function') {
        window.resetTabCache();
    }
    window.location.reload();
}

export function toggleRegisterRoleMode(roleVal) {
    const singleWrap = document.getElementById('regSingleChapterWrapper');
    const multiWrap = document.getElementById('regMultiChapterWrapper');
    const nbodWrap = document.getElementById('regNbodWrapper');
    const singleSelect = document.getElementById('lRegChapterSelect');

    singleWrap?.classList.add('hidden');
    multiWrap?.classList.add('hidden');
    nbodWrap?.classList.add('hidden');
    if (singleSelect) singleSelect.required = false;

    if (roleVal === 'NVP') {
        multiWrap?.classList.remove('hidden');
    } else if (roleVal === 'NBOD') {
        nbodWrap?.classList.remove('hidden');
    } else {
        singleWrap?.classList.remove('hidden');
        if (singleSelect) singleSelect.required = true;
    }
}

export function updateNvpChapterCount() {
    const checked = document.querySelectorAll('input[name="nvpChapterItem"]:checked').length;
    const badge = document.getElementById('nvpSelectedCountBadge');
    if (badge) badge.textContent = `${checked} dipilih`;
}

window.toggleRegisterRoleMode = toggleRegisterRoleMode;
window.updateNvpChapterCount = updateNvpChapterCount;