import { fetchAPI } from './api.js';
import {
    checkAuthSession, handleAuthLogin, handleAuthRegister,
    handleAuthForgotPassword, handleAuthResetPassword, handleLogout, switchLandingForm,
    state, isAdminRole, isNvpRole, isNbodRole
} from './auth.js';

import { renderDashboard } from './dashboard.js';
import { renderDeadlineCalendarWidget, renderUpcomingDeadlines } from './calendar.js';
import { renderCategoryPills, filterCategory, renderStandardsList, handleModalSubmit } from './standards.js';
import { loadStarLeaderboard, loadKpiLeaderboard } from './leaderboard.js';
import {
    loadChapters,
    applyReadOnlyModeForNVP,
    switchTab,
    changeChapter,
    loadChapterKpiFormData,
    restoreActiveTab
} from './ui.js';
import { renderDynamicKpiForm } from './kpi.js';

import {
    loadReferenceDocuments,
    setRefCategoryFilter,
    filterReferenceDocs,
    previewReferenceDoc
} from './reference-viewer.js';

let standardsData = [];
let chapterSubmissions = {};

function normalizeChapterName(name) {
    return String(name || '')
        .replace(/^JCI\s+/i, '')
        .trim()
        .toLowerCase();
}

export async function loadData() {
    try {
        const [_, stdRes, subRes, leadRes] = await Promise.all([
            loadChapters(),
            fetchAPI('/standards'),
            fetchAPI(`/submissions/${encodeURIComponent(state.currentChapter)}`),
            fetchAPI('/leaderboard')
        ]);

        fetchAPI('/tickets/unread-count').then(async (tRes) => {
            if (tRes && tRes.ok) {
                const { count } = await tRes.json();
                ['sidebarOpenTicketBadge', 'drawerOpenTicketBadge'].forEach(id => {
                    const badge = document.getElementById(id);
                    if (badge) {
                        badge.textContent = count > 99 ? '99+' : count;
                        badge.classList.toggle('hidden', !count || count <= 0);
                    }
                });
            }
        }).catch(() => {});

        const chapEncoded = encodeURIComponent(state.currentChapter || '');
        fetchAPI(`/notifications/unread-count?chapter=${chapEncoded}`).then(async (nRes) => {
            if (nRes && nRes.ok) {
                const { count } = await nRes.json();
                const badge = document.getElementById('headerNotifBadge');
                if (badge) {
                    badge.textContent = count > 99 ? '99+' : count;
                    badge.classList.toggle('hidden', !count || count <= 0);
                }
            }
        }).catch(() => {});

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

        const currentChapName = normalizeChapterName(state.currentChapter || 'Jakarta');
        let currentChapterData = leadList.find(item => {
            const itemClean = normalizeChapterName(item.chapter_name || item.name || '');
            return itemClean === currentChapName;
        }) || {
            chapter_name: state.currentChapter,
            total_score: 0,
            breakdown: { Efficiency: 0, Network: 0, Experience: 0, Outreach: 0, Impact: 0 }
        };

        renderCategoryPills(standardsData);
        renderDashboard(currentChapterData, leadList, chapterSubmissions, standardsData);
        renderDeadlineCalendarWidget(standardsData, chapterSubmissions);
        renderUpcomingDeadlines(standardsData, chapterSubmissions);
        renderStandardsList(standardsData, chapterSubmissions);
        loadStarLeaderboard(leadList);

        // Render NVP Supervision Digest / National Supervision Radar secara lazy-load
        if (isAdminRole() || isNvpRole()) {
            import('./nvp-digest.js?v=20261202h').then(m => {
                m.renderNvpWeeklyDigestWidget?.();
            }).catch(() => {});
        }

        // Render NBOD Executive Overview secara lazy-load khusus untuk role NBOD
        if (isNbodRole()) {
            import('./nbod-summary.js?v=20261202b').then(m => {
                m.renderNbodExecutiveSummary?.(leadList, standardsData, chapterSubmissions);
            }).catch(() => {});
        }

        if (isAdminRole()) {
            const [adminIdxMod, chaptersAdminMod, stdAdminMod, stdAuditMod, usersMod, kpiAuditMod, archivesMod] = await Promise.all([
                import('./admin/index.js'),
                import('./admin/chapters.js'),
                import('./admin/standards-admin.js'),
                import('./admin/standards-audit.js'),
                import('./admin/users.js'),
                import('./admin/kpi-audit.js'),
                import('./admin/archives.js')
            ]);

            adminIdxMod.initAdminGlobals();
            Object.assign(window, chaptersAdminMod, stdAdminMod, stdAuditMod, usersMod, kpiAuditMod, archivesMod);

            stdAuditMod.renderEvaluatorPortal?.(chapterSubmissions);
            stdAdminMod.renderAdminStandardsList?.(standardsData);
            usersMod.loadPendingUsers?.();
            kpiAuditMod.loadAdminKpiSubmissions?.();
        } else {
            applyReadOnlyModeForNVP();
        }

        await restoreActiveTab();
    } catch (err) {
        console.error("Critical error loading data:", err);
    }
}

window.loadAnnualArchives = async function () {
    const mod = await import('./admin/archives.js');
    Object.assign(window, mod);
    return mod.loadAnnualArchives?.();
};

window.toggleNotificationDropdown = async function (e) {
    const mod = await import('./notifications.js?v=20261201g');
    return mod.toggleNotificationDropdown(e);
};

Object.assign(window, {
    loadData,
    loadChapters,
    applyReadOnlyModeForNVP,
    checkAuthSession,
    handleAuthLogin,
    handleAuthRegister,
    handleLogout,
    handleAuthForgotPassword,
    handleAuthResetPassword,
    switchLandingForm,
    switchTab,
    changeChapter,
    filterCategory,
    renderDynamicKpiForm,
    loadChapterKpiFormData,
    loadKpiLeaderboard,
    loadReferenceDocuments,
    setRefCategoryFilter,
    filterReferenceDocs,
    previewReferenceDoc
});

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
    const evaluatorSidebarMenu = document.getElementById('evaluatorSidebarMenu');
    const mobileEvaluatorDrawerSection = document.getElementById('mobileEvaluatorDrawerSection');

    if (nameEl) nameEl.textContent = userData.name || 'User Chapter';
    if (roleEl) roleEl.textContent = userData.role || 'Chapter PIC';

    const isEvaluator = userData.is_evaluator || userData.role?.toLowerCase().includes('evaluator') || userData.role?.toLowerCase().includes('admin');

    if (evaluatorNavBtn) evaluatorNavBtn.classList.add('hidden');
    if (evaluatorDrawerBtn) evaluatorDrawerBtn.classList.add('hidden');

    [evaluatorSidebarMenu, mobileEvaluatorDrawerSection].forEach(el => {
        if (el) {
            el.classList.toggle('hidden', !isEvaluator);
        }
    });
}