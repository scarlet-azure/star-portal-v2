import { fetchAPI } from './api.js';
import { 
    checkAuthSession, handleAuthLogin, handleAuthRegister, 
    handleAuthForgotPassword, handleAuthResetPassword, handleLogout, switchLandingForm, state 
} from './auth.js';

import { renderDashboard } from './dashboard.js';
import { renderDeadlineCalendarWidget, renderUpcomingDeadlines } from './calendar.js';
import { renderCategoryPills, filterCategory, renderStandardsList, handleModalSubmit } from './standards.js';

import { 
    initAdminGlobals,
    loadChapters,
    renderEvaluatorPortal,
    renderAdminStandardsList,
    loadAdminKpiSubmissions,
    loadPendingUsers,
    loadHandbooks,
    loadAnnualArchives
} from './admin/index.js';

import { loadStarLeaderboard, loadKpiLeaderboard } from './leaderboard.js';
import { switchTab, changeChapter, loadChapterKpiFormData } from './ui.js';
import { renderDynamicKpiForm } from './kpi.js';

// Daftarkan seluruh fungsi Admin ke window secara otomatis
initAdminGlobals();

let standardsData = [];
let chapterSubmissions = {};

export async function loadData() {
    try {
        await loadChapters();

        try { if (typeof renderDynamicKpiForm === 'function') await renderDynamicKpiForm(); } catch (e) {}
        try { if (typeof loadChapterKpiFormData === 'function') await loadChapterKpiFormData(); } catch (e) {}
        try { await loadHandbooks(); } catch (e) {}

        const [stdRes, subRes, leadRes] = await Promise.all([
            fetchAPI('/standards'),
            fetchAPI(`/submissions/${encodeURIComponent(state.currentChapter)}`),
            fetchAPI('/leaderboard')
        ]);

        standardsData = [];
        if (stdRes && stdRes.ok) {
            const stdJson = await stdRes.json();
            standardsData = Array.isArray(stdJson) ? stdJson : (stdJson.data || stdJson.standards || []);
        }

        chapterSubmissions = {};
        if (subRes && subRes.ok) {
            const subRaw = await subRes.json();
            if (Array.isArray(subRaw)) {
                subRaw.forEach(s => { chapterSubmissions[s.standard_id] = s; });
            } else if (typeof subRaw === 'object' && subRaw !== null) {
                chapterSubmissions = subRaw;
            }
        }

        window.standardsData = standardsData;
        window.chapterSubmissions = chapterSubmissions;

        let leadList = [];
        if (leadRes && leadRes.ok) {
            const leaderboardData = await leadRes.json();
            leadList = Array.isArray(leaderboardData) ? leaderboardData : [];
        }

        const currentChapName = (state.currentChapter || 'Jakarta').replace(/^JCI\s+/i, '').trim().toLowerCase();
        
        let currentChapterData = leadList.find(item => {
            const itemClean = (item.chapter_name || item.name || '').replace(/^JCI\s+/i, '').trim().toLowerCase();
            return itemClean === currentChapName || itemClean.includes(currentChapName) || currentChapName.includes(itemClean);
        });

        if (!currentChapterData) {
            currentChapterData = {
                chapter_name: state.currentChapter,
                total_score: 0,
                breakdown: { Efficiency: 0, Network: 0, Experience: 0, Outreach: 0, Impact: 0 }
            };
        }

        renderCategoryPills(standardsData);
        renderDashboard(currentChapterData, leadList, chapterSubmissions, standardsData);
        
        renderDeadlineCalendarWidget(standardsData, chapterSubmissions);
        renderUpcomingDeadlines(standardsData, chapterSubmissions);
        renderStandardsList(standardsData, chapterSubmissions);
        renderEvaluatorPortal(chapterSubmissions);
        renderAdminStandardsList(standardsData);
        
        loadStarLeaderboard(leadList);
        loadPendingUsers();
        await loadKpiLeaderboard();
        loadAdminKpiSubmissions();

    } catch (err) {
        console.error("Critical error loading data:", err);
    }
    try { await loadAnnualArchives(); } catch (e) {}
}

// Core & Non-Admin Global Binds
window.loadData = loadData;
window.checkAuthSession = checkAuthSession;
window.handleAuthLogin = handleAuthLogin;
window.handleAuthRegister = handleAuthRegister;
window.handleLogout = handleLogout;
window.handleAuthForgotPassword = handleAuthForgotPassword;
window.handleAuthResetPassword = handleAuthResetPassword;
window.switchLandingForm = switchLandingForm;
window.switchTab = switchTab;
window.changeChapter = changeChapter;
window.filterCategory = filterCategory;

document.addEventListener('DOMContentLoaded', () => {
    checkAuthSession(loadData);
  
    const subForm = document.getElementById('submissionForm');
    if (subForm) {
        subForm.addEventListener('submit', handleModalSubmit);
    }
  
    const searchInput = document.getElementById('searchInput');
    if (searchInput) {
        searchInput.addEventListener('input', () => {
            if (typeof renderStandardsList === 'function' && Array.isArray(window.standardsData)) {
                renderStandardsList(window.standardsData, window.chapterSubmissions || {});
            }
        });
    }

    loadHandbooks();

    const refTabBtn = document.getElementById('tabBtn-reference') || document.querySelector('[onclick*="reference"]');
    if (refTabBtn) {
        refTabBtn.addEventListener('click', () => loadHandbooks());
    }

    const archiveTabBtn = document.getElementById('tabBtn-archive') || document.querySelector('[onclick*="archive"]');
    if (archiveTabBtn) {
        archiveTabBtn.addEventListener('click', () => loadAnnualArchives());
    }
});

document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
        document.querySelectorAll('.fixed:not(.hidden)').forEach(modal => {
            modal.classList.add('hidden');
        });
        document.body.classList.remove('overflow-hidden');
    }
});

export function closeModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) modal.classList.add('hidden');
    document.body.classList.remove('overflow-hidden');
}
window.closeModal = closeModal;

export function updateUIBasedOnUserRole(userData) {
    const nameEl = document.getElementById('headerUserName');
    const roleEl = document.getElementById('headerUserRole');
    const evaluatorNavBtn = document.getElementById('evaluatorNavBtn');
    const evaluatorDrawerBtn = document.getElementById('evaluatorDrawerBtn');

    if (nameEl) nameEl.textContent = userData.name || 'User Chapter';
    if (roleEl) roleEl.textContent = userData.role || 'Chapter PIC';

    const isEvaluator = userData.is_evaluator || userData.role?.toLowerCase().includes('evaluator') || userData.role?.toLowerCase().includes('admin');

    // Tampilkan atau sembunyikan tombol Evaluator Desk di Sidebar Desktop & Mobile Drawer
    [evaluatorNavBtn, evaluatorDrawerBtn].forEach(btn => {
        if (btn) {
            if (isEvaluator) {
                btn.classList.remove('hidden');
            } else {
                btn.classList.add('hidden');
            }
        }
    });
}