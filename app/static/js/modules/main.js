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

const MASTER_CACHE_TTL_MS = 45 * 1000;
const masterDataCache = {
    standards: { data: null, fetchedAt: 0 },
    leaderboard: { data: null, fetchedAt: 0 }
};

export function invalidateMasterCache(keys = ['standards', 'leaderboard']) {
    const list = Array.isArray(keys) ? keys : [keys];
    list.forEach(k => {
        if (masterDataCache[k]) {
            masterDataCache[k] = { data: null, fetchedAt: 0 };
        }
    });
}

async function getStandardsCached(forceRefresh = false) {
    const now = Date.now();
    const entry = masterDataCache.standards;
    if (!forceRefresh && entry.data && (now - entry.fetchedAt) < MASTER_CACHE_TTL_MS) {
        return entry.data;
    }
    const res = await fetchAPI('/standards');
    if (!res || !res.ok) {
        return entry.data || [];
    }
    const stdJson = await res.json();
    const list = Array.isArray(stdJson) ? stdJson : (stdJson.data || stdJson.standards || []);
    masterDataCache.standards = { data: list, fetchedAt: now };
    return list;
}

async function getLeaderboardCached(forceRefresh = false) {
    const now = Date.now();
    const entry = masterDataCache.leaderboard;
    if (!forceRefresh && entry.data && (now - entry.fetchedAt) < MASTER_CACHE_TTL_MS) {
        return entry.data;
    }
    const res = await fetchAPI('/leaderboard');
    if (!res || !res.ok) {
        return entry.data || [];
    }
    const leaderboardData = await res.json();
    const list = Array.isArray(leaderboardData) ? leaderboardData : [];
    masterDataCache.leaderboard = { data: list, fetchedAt: now };
    return list;
}

function normalizeChapterName(name) {
    return String(name || '')
        .replace(/^JCI\s+/i, '')
        .trim()
        .toLowerCase();
}

export async function loadData(forceMasterRefresh = false) {
    try {
        const [_, cachedStd, subRes, cachedLead] = await Promise.all([
            loadChapters(),
            getStandardsCached(forceMasterRefresh),
            fetchAPI(`/submissions/${encodeURIComponent(state.currentChapter)}`),
            getLeaderboardCached(forceMasterRefresh)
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

        standardsData = Array.isArray(cachedStd) ? cachedStd : [];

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

        const leadList = Array.isArray(cachedLead) ? cachedLead : [];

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
            import('./nbod-summary.js?v=20261202c').then(m => {
                m.renderNbodExecutiveSummary?.(leadList, standardsData, chapterSubmissions);
            }).catch(() => {});
        }

        if (isAdminRole()) {
            await renderAdminDeadlineReminderCard();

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
    invalidateMasterCache,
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

async function renderAdminDeadlineReminderCard() {
    if (!isAdminRole()) {
        document.getElementById('adminDeadlineReminderCard')?.remove();
        return;
    }

    const host =
        document.getElementById('adminDeadlineReminderHost') ||
        document.getElementById('evaluatorSubmissionsList')?.parentElement ||
        document.getElementById('tab-evaluator');

    if (!host) return;

    let card = document.getElementById('adminDeadlineReminderCard');
    if (!card) {
        card = document.createElement('div');
        card.id = 'adminDeadlineReminderCard';
        card.className = 'p-4 rounded-2xl bg-white border border-slate-200 shadow-2xs space-y-3 text-xs';
        card.innerHTML = `
            <div class="flex flex-wrap items-center justify-between gap-2">
                <div>
                    <div class="flex items-center gap-2">
                        <span class="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-extrabold uppercase">
                            WIB Auto-Reminder
                        </span>
                        <span id="reminderCardDateWib" class="text-[11px] font-bold text-slate-400"></span>
                    </div>
                    <h4 class="text-xs font-extrabold text-slate-900 mt-1">
                        Pengingat Deadline Standar (H-7 & H-2 WIB)
                    </h4>
                </div>
                <div class="flex items-center gap-2">
                    <button type="button" id="btnPreviewDeadlineReminders" onclick="previewDeadlineRemindersWib()"
                        class="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-extrabold text-[11px] cursor-pointer transition inline-flex items-center gap-1.5">
                        <i class="fa-solid fa-eye"></i> Preview
                    </button>
                    <button type="button" id="btnRunDeadlineReminders" onclick="runDeadlineRemindersWib()"
                        class="px-3 py-1.5 rounded-xl bg-jci-blue hover:bg-jci-navy text-white font-extrabold text-[11px] cursor-pointer transition inline-flex items-center gap-1.5">
                        <i class="fa-solid fa-bell"></i> Kirim Pengingat
                    </button>
                </div>
            </div>
            <div id="deadlineReminderCardResult" class="text-[11px] text-slate-500 bg-slate-50 border border-slate-200/80 rounded-xl p-2.5">
                Klik <strong>Preview</strong> untuk melihat chapter & standar dengan sisa H-7 atau H-2 hari (WIB) yang belum disubmit/masih revisi.
            </div>
        `;
    }

    if (card.parentElement !== host) {
        host.prepend(card);
    }
}

function renderReminderResultBox(data, isRun = false) {
    const dateEl = document.getElementById('reminderCardDateWib');
    const boxEl = document.getElementById('deadlineReminderCardResult');
    if (dateEl && data?.date_wib) {
        dateEl.textContent = `Tanggal WIB: ${data.date_wib}`;
    }
    if (!boxEl) return;

    if (!data) {
        boxEl.innerHTML = `<span class="text-rose-600 font-bold">Gagal memuat data pengingat deadline.</span>`;
        return;
    }

    const items = Array.isArray(data.items) ? data.items : [];
    const headerNote = isRun
        ? `<div class="font-extrabold text-emerald-700 mb-1">${data.message || `Terkirim: ${data.count} notifikasi.`}</div>`
        : `<div class="font-extrabold text-slate-800 mb-1">Ditemukan ${data.count || 0} target pengingat (duplikat terlewati: ${data.skipped_duplicates || 0})</div>`;

    if (!items.length) {
        boxEl.innerHTML = `${headerNote}<div class="text-slate-500">${data.note || 'Tidak ada standar aktif pada milestone H-7 atau H-2 hari ini.'}</div>`;
        return;
    }

    const previewRows = items.slice(0, 6).map(it =>
        `<li class="truncate">• <strong>${it.chapter_name}</strong> — ${it.standard_id} (H-${it.days_left}, deadline ${it.deadline}, <em>${it.reason}</em>)</li>`
    ).join('');
    const moreText = items.length > 6 ? `<div class="text-[10px] text-slate-400 mt-1">+${items.length - 6} item lainnya</div>` : '';

    boxEl.innerHTML = `${headerNote}<ul class="space-y-0.5 text-slate-700">${previewRows}</ul>${moreText}`;
}

export async function previewDeadlineRemindersWib() {
    const btn = document.getElementById('btnPreviewDeadlineReminders');
    if (btn) btn.disabled = true;
    try {
        const res = await fetchAPI('/admin/reminders/preview');
        const data = res && res.ok ? await res.json() : null;
        renderReminderResultBox(data, false);
        return data;
    } finally {
        if (btn) btn.disabled = false;
    }
}

export async function runDeadlineRemindersWib() {
    const btn = document.getElementById('btnRunDeadlineReminders');
    if (btn) btn.disabled = true;
    try {
        const res = await fetchAPI('/admin/reminders/run-deadlines?force_test=true', { method: 'POST' });
        const data = res && res.ok ? await res.json() : null;
        renderReminderResultBox(data, true);
        return data;
    } finally {
        if (btn) btn.disabled = false;
    }
}

window.renderAdminDeadlineReminderCard = renderAdminDeadlineReminderCard;
window.previewDeadlineRemindersWib = previewDeadlineRemindersWib;
window.runDeadlineRemindersWib = runDeadlineRemindersWib;