import { fetchAPI } from './api.js';
import { state, isAdminRole, isNvpRole, isNbodRole, isReadOnlyObserverRole, applyRolePermissions } from './auth.js';

const loadedTabState = {};
const ACTIVE_MAIN_TAB_KEY = 'jci_active_main_tab';
let kpiFormDirty = false;
let kpiDirtyListenerBound = false;

export function resetTabCache() {
    Object.keys(loadedTabState).forEach(k => delete loadedTabState[k]);
}

function bindKpiDirtyWatcher() {
    if (kpiDirtyListenerBound) return;
    const kpiTab = document.getElementById('tab-kpi');
    if (!kpiTab) return;

    const markDirty = () => {
        if (!isReadOnlyObserverRole()) {
            kpiFormDirty = true;
        }
    };
    kpiTab.addEventListener('input', markDirty);
    kpiTab.addEventListener('change', markDirty);
    kpiDirtyListenerBound = true;
}

function confirmDiscardKpiChangesIfNeeded() {
    if (!kpiFormDirty || isReadOnlyObserverRole()) return true;
    const ok = confirm('Ada perubahan pada Form KPI Self-Assessment yang belum disimpan. Lanjutkan tanpa menyimpan?');
    if (ok) {
        kpiFormDirty = false;
    }
    return ok;
}

// ==========================================
// 0. LOAD CHAPTERS & READ-ONLY GUARD
// ==========================================
export async function loadChapters() {
    try {
        let res = await fetchAPI('/chapters');
        if (!res || !res.ok) {
            res = await fetch('/api/chapters');
        }
        if (!res || !res.ok) return;

        const raw = await res.json();
        const list = Array.isArray(raw) ? raw : (raw.chapters || raw.data || []);

        const regSelect = document.getElementById('lRegChapterSelect');
        if (regSelect) {
            regSelect.innerHTML = list.length
                ? `<option value="">-- Pilih Chapter --</option>` + list.map(c => `<option value="${c.name}">${c.name}</option>`).join('')
                : `<option value="">Daftar chapter kosong</option>`;
        }

        const nvpChecklist = document.getElementById('lRegNvpChaptersChecklist');
        if (nvpChecklist) {
            nvpChecklist.innerHTML = list.map(c => `
                <label class="flex items-center gap-2 p-1.5 rounded-lg hover:bg-indigo-50/70 cursor-pointer select-none">
                    <input type="checkbox" name="nvpChapterItem" value="${c.name}" onchange="updateNvpChapterCount()"
                        class="rounded text-indigo-600 focus:ring-indigo-500">
                    <span class="font-semibold text-slate-700 truncate">${c.name}</span>
                </label>
            `).join('');
        }

        let visibleChapters = list;
        if (isNvpRole() && Array.isArray(state.assignedChapters) && state.assignedChapters.length > 0) {
            const allowedSet = state.assignedChapters.map(n => n.replace(/^JCI\s+/i, '').trim().toLowerCase());
            visibleChapters = list.filter(c => allowedSet.includes(c.name.replace(/^JCI\s+/i, '').trim().toLowerCase()));
        }

        const topOptionsHtml = visibleChapters.map(c => `
            <option value="${c.name}" class="text-slate-900" ${c.name === state.currentChapter ? 'selected' : ''}>
                ${c.name}
            </option>
        `).join('');

        ['chapterSelect', 'headerChapterSelect'].forEach(elId => {
            const el = document.getElementById(elId);
            if (el) {
                el.innerHTML = topOptionsHtml;
                if (state.currentChapter) el.value = state.currentChapter;
                el.onchange = (e) => changeChapter(e.target.value);
            }
        });

        const evalSelect = document.getElementById('evalChapterSelect');
        if (evalSelect) {
            evalSelect.innerHTML = list.map(c => `
                <option value="${c.name}" class="text-slate-900" ${c.name === state.currentChapter ? 'selected' : ''}>
                    ${c.name}
                </option>
            `).join('');
        }
    } catch (err) {
        console.error('Gagal memuat daftar chapter:', err);
    }
}

export function applyReadOnlyModeForNVP() {
    const isObserver = isReadOnlyObserverRole();

    const readOnlyTabIds = ['standards', 'kpi', 'project-reports'];
    readOnlyTabIds.forEach(tId => {
        [`tabBtn-${tId}`, `tabBtn-${tId}-nav`, `tabBtn-${tId}-drawer`].forEach(btnId => {
            const btn = document.getElementById(btnId);
            if (!btn) return;
            const existingBadge = btn.querySelector('.observer-ro-badge');
            if (isObserver) {
                if (!existingBadge) {
                    const badge = document.createElement('span');
                    badge.className = 'observer-ro-badge ml-auto px-1.5 py-0.5 rounded bg-sky-100 text-sky-800 text-[9px] font-extrabold uppercase shrink-0';
                    badge.textContent = 'Read-Only';
                    btn.appendChild(badge);
                }
            } else if (existingBadge) {
                existingBadge.remove();
            }
        });
    });

    if (!isObserver) return;

    document.querySelectorAll('#tab-kpi input, #tab-kpi select, #tab-kpi textarea').forEach(el => {
        el.disabled = true;
        el.classList.add('bg-slate-100', 'cursor-not-allowed');
    });

    const hideSelectors = [
        '#btnOpenNewProjectModal',
        '#kpiSubmitBtn',
        '#kpiDraftBtn',
        '[onclick*="promoteReportToAward"]',
        '[onclick*="deleteChapterProjectReport"]',
        '[onclick*="openProjectReportFormModal"]',
        '[onclick*="openSubmissionModal"]',
        '[onclick*="saveKpiDraft"]',
        '[onclick*="submitKpiFinal"]'
    ];
    document.querySelectorAll(hideSelectors.join(',')).forEach(el => {
        el.classList.add('hidden');
    });
}

export async function restoreActiveTab() {
    bindKpiDirtyWatcher();
    const savedTab = localStorage.getItem(ACTIVE_MAIN_TAB_KEY);
    if (!savedTab || savedTab === 'dashboard') {
        applyReadOnlyModeForNVP();
        return;
    }

    if (savedTab === 'evaluator' && !isAdminRole()) {
        localStorage.setItem(ACTIVE_MAIN_TAB_KEY, 'dashboard');
        return;
    }

    if (document.getElementById(`tab-${savedTab}`)) {
        await switchTab(savedTab);
    }
}

// ==========================================
// 1. MOBILE HAMBURGER DRAWER TOGGLE
// ==========================================
export function toggleMobileMenu() {
    const drawer = document.getElementById('mobileDrawer');
    if (drawer) {
        drawer.classList.toggle('hidden');
    }
}

export function closeMobileMenuIfOpen() {
    const drawer = document.getElementById('mobileDrawer');
    if (drawer && !drawer.classList.contains('hidden')) {
        drawer.classList.add('hidden');
    }
}

// ==========================================
// 2. SWITCH TAB UTAMA PORTAL (ON-DEMAND LAZY LOAD)
// ==========================================
export async function switchTab(tabId, subTab = null) {
    bindKpiDirtyWatcher();

    const currentTabEl = document.querySelector('.tab-content:not(.hidden)');
    if (currentTabEl && currentTabEl.id === 'tab-kpi' && tabId !== 'kpi') {
        if (!confirmDiscardKpiChangesIfNeeded()) return;
    }

    if (tabId === 'evaluator' && !isAdminRole()) {
        alert("Evaluator Portal hanya dapat diakses oleh National Admin.");
        return;
    }

    localStorage.setItem(ACTIVE_MAIN_TAB_KEY, tabId);

    document.querySelectorAll('.tab-content').forEach(el => el.classList.add('hidden'));

    const target = document.getElementById(`tab-${tabId}`);
    if (target) {
        target.classList.remove('hidden');
    } else {
        console.warn(`Tab #tab-${tabId} belum di-include di index.html!`);
    }

    const allTabIds = ['dashboard', 'standards', 'kpi', 'project-reports', 'evaluator', 'leaderboard', 'archive', 'reference', 'tickets'];
    allTabIds.forEach(id => {
        [`tabBtn-${id}`, `tabBtn-${id}-nav`, `tabBtn-${id}-drawer`].forEach(btnId => {
            const btn = document.getElementById(btnId);
            if (btn) {
                btn.classList.remove('bg-jci-blue', 'text-white', 'shadow-xs', 'shadow-sm', 'shadow-md');
                btn.classList.add('bg-slate-50', 'text-slate-700', 'hover:bg-slate-100');
            }
        });
    });

    if (tabId !== 'evaluator') {
        document.querySelectorAll('.admin-subtab-btn, #evaluatorSidebarMenu button').forEach(btn => {
            btn.classList.remove('bg-jci-blue', 'text-white', 'shadow-xs');
            btn.classList.add('text-slate-600', 'hover:bg-slate-100');
        });

        [`tabBtn-${tabId}`, `tabBtn-${tabId}-nav`, `tabBtn-${tabId}-drawer`].forEach(btnId => {
            const activeBtn = document.getElementById(btnId);
            if (activeBtn) {
                activeBtn.classList.remove('bg-slate-50', 'text-slate-700', 'hover:bg-slate-100');
                activeBtn.classList.add('bg-jci-blue', 'text-white', 'shadow-xs');
            }
        });
    }

    const mobileTitleEl = document.getElementById('mobileActiveNavTitle');
    if (mobileTitleEl) {
        const titles = {
            'dashboard': 'Executive Dashboard',
            'standards': 'Standards & Submissions',
            'kpi': 'KPI Self-Assessment Form',
            'project-reports': 'Project Reports & Awards',
            'evaluator': 'Evaluator Desk',
            'leaderboard': 'Leaderboard',
            'archive': 'Archives',
            'reference': 'Reference',
            'tickets': 'Support & Resolution'
        };
        mobileTitleEl.textContent = titles[tabId] || 'Portal Menu';
    }

    if (tabId === 'evaluator') {
        if (subTab && typeof window.switchAdminSubTab === 'function') {
            await window.switchAdminSubTab(subTab);
        } else if (!subTab && typeof window.restoreAdminSubTab === 'function') {
            await window.restoreAdminSubTab();
        }
        return;
    }

    const cacheKey = `${state.currentChapter}_${tabId}`;
    if (!loadedTabState[cacheKey]) {
        loadedTabState[cacheKey] = true;

        if (tabId === 'leaderboard') {
            if (typeof window.loadKpiLeaderboard === 'function') await window.loadKpiLeaderboard();
        } else if (tabId === 'kpi') {
            if (typeof window.renderDynamicKpiForm === 'function') await window.renderDynamicKpiForm();
            await loadChapterKpiFormData();
        } else if (tabId === 'project-reports') {
            const mod = await import('./project-reports.js?v=20261202a');
            await mod.loadProjectReportsTab();
        } else if (tabId === 'reference') {
            if (typeof window.loadReferenceDocuments === 'function') await window.loadReferenceDocuments();
        } else if (tabId === 'archive') {
            if (typeof window.loadAnnualArchives === 'function') await window.loadAnnualArchives();
        } else if (tabId === 'tickets') {
            const mod = await import('./tickets.js?v=20261202u');
            await mod.loadTicketsTab();
        }
    }

    applyReadOnlyModeForNVP();
}

// ==========================================
// 2.5 DIRECT MODAL HELPERS UNTUK SUPPORT TICKET
// ==========================================
export async function openNewTicketModal() {
    const modal = document.getElementById('newTicketModal');
    if (!modal) return;
    modal.classList.remove('hidden');
    try {
        await import('./tickets.js?v=20261202u');
    } catch (err) {
        console.error('Gagal memuat modul tickets.js:', err);
    }
}

export function closeNewTicketModal() {
    const modal = document.getElementById('newTicketModal');
    if (!modal) return;
    modal.classList.add('hidden');
}

// ==========================================
// 3. CHANGE CHAPTER HANDLER
// ==========================================
export function changeChapter(chap) {
    if (!chap || chap === state.currentChapter) return;
    if (!confirmDiscardKpiChangesIfNeeded()) {
        ['chapterSelect', 'headerChapterSelect'].forEach(elId => {
            const el = document.getElementById(elId);
            if (el && state.currentChapter) el.value = state.currentChapter;
        });
        return;
    }

    state.currentChapter = chap;
    localStorage.setItem('jci_chapter', chap);
    resetTabCache();
    applyRolePermissions();

    const dashTitle = document.getElementById('dashChapterTitle');
    if (dashTitle) dashTitle.innerHTML = `${chap} <span class="text-xs font-semibold text-sky-300 ml-1.5"><i class="fa-solid fa-spinner fa-spin"></i></span>`;

    const subTitle = document.getElementById('evalAuditSubtitle');
    if (subTitle) subTitle.textContent = `Showing submissions for ${chap}`;

    if (window.loadData) window.loadData();
}

// ==========================================
// 4. KPI SUB-TAB NAVIGATOR (10 ASPEK)
// ==========================================
export function switchKpiTab(tabIdx) {
    document.querySelectorAll('.kpi-tab-content').forEach(el => el.classList.add('hidden'));
    document.querySelectorAll('.kpi-tab-btn').forEach(btn => {
        btn.classList.remove('bg-emerald-600', 'text-white');
        btn.classList.add('text-slate-600');
    });

    const activeContent = document.getElementById(`kpi-tab-content-${tabIdx}`);
    const activeBtn = document.getElementById(`kpi-tab-btn-${tabIdx}`);

    if (activeContent) activeContent.classList.remove('hidden');
    if (activeBtn) {
        activeBtn.classList.add('bg-emerald-600', 'text-white');
        activeBtn.classList.remove('text-slate-600');
    }
}

export function toggleKpiSection(id) {
    const el = document.getElementById(id);
    if (el) el.classList.toggle('hidden');
}

// ==========================================
// 5. LOAD KPI DRAFT & SUBMITTED DATA TO FORM
// ==========================================
export async function loadChapterKpiFormData() {
    try {
        const res = await fetchAPI(`/kpi/my-submission?chapter_name=${encodeURIComponent(state.currentChapter)}&year=2026`);
        if (!res || !res.ok) return;

        const data = await res.json();
        if (!data) return;

        const badgeEl = document.getElementById('kpiStatusBadge');
        const scoreEl = document.getElementById('kpiScoreTotal');
        if (badgeEl) badgeEl.textContent = `Status: ${data.status || 'Draft'}`;
        if (scoreEl) scoreEl.textContent = `${data.evaluator_score || 0} pts`;

        if (data.membership_data) {
            if (data.membership_data.lbod_status_score && document.getElementById('kpi_lbod_status')) document.getElementById('kpi_lbod_status').value = data.membership_data.lbod_status_score;
            if (data.membership_data.declare_status_score && document.getElementById('kpi_declare_status')) document.getElementById('kpi_declare_status').value = data.membership_data.declare_status_score;
            if (data.membership_data.declared_count && document.getElementById('kpi_declared_count')) document.getElementById('kpi_declared_count').value = data.membership_data.declared_count;
            if (data.membership_data.dues_status_score && document.getElementById('kpi_dues_status')) document.getElementById('kpi_dues_status').value = data.membership_data.dues_status_score;
            if (data.membership_data.dues_amount && document.getElementById('kpi_dues_amount')) document.getElementById('kpi_dues_amount').value = data.membership_data.dues_amount;
            if (data.membership_data.has_database_score && document.getElementById('kpi_has_database')) document.getElementById('kpi_has_database').value = data.membership_data.has_database_score;
            if (data.membership_data.database_url && document.getElementById('kpi_database_url')) document.getElementById('kpi_database_url').value = data.membership_data.database_url;
        }

        if (data.legality_data) {
            if (document.getElementById('kpi_leg_adart')) document.getElementById('kpi_leg_adart').checked = !!data.legality_data.adart;
            if (document.getElementById('kpi_leg_notaris')) document.getElementById('kpi_leg_notaris').checked = !!data.legality_data.notaris;
            if (document.getElementById('kpi_leg_sk')) document.getElementById('kpi_leg_sk').checked = !!data.legality_data.sk;
            if (document.getElementById('kpi_leg_npwp')) document.getElementById('kpi_leg_npwp').checked = !!data.legality_data.npwp;
            if (document.getElementById('kpi_leg_bank')) document.getElementById('kpi_leg_bank').checked = !!data.legality_data.bank;
            if (document.getElementById('kpi_leg_pajak')) document.getElementById('kpi_leg_pajak').checked = !!data.legality_data.pajak;
            if (document.getElementById('kpi_leg_keuangan')) document.getElementById('kpi_leg_keuangan').checked = !!data.legality_data.keuangan;
            if (document.getElementById('kpi_leg_audit')) document.getElementById('kpi_leg_audit').checked = !!data.legality_data.audit;
            if (data.legality_data.folder_url && document.getElementById('kpi_legality_folder_url')) document.getElementById('kpi_legality_folder_url').value = data.legality_data.folder_url;
        }

        if (data.poa_data) {
            if (data.poa_data.time_score && document.getElementById('kpi_poa_time')) document.getElementById('kpi_poa_time').value = data.poa_data.time_score;
            if (data.poa_data.pct && document.getElementById('kpi_poa_pct')) document.getElementById('kpi_poa_pct').value = data.poa_data.pct;
            if (data.poa_data.strategic_plan_desc && document.getElementById('kpi_strategic_plan_desc')) document.getElementById('kpi_strategic_plan_desc').value = data.poa_data.strategic_plan_desc;
        }

        if (data.impact_data) {
            if (data.impact_data.needs && document.getElementById('kpi_impact_needs')) document.getElementById('kpi_impact_needs').value = data.impact_data.needs;
            if (data.impact_data.projects && document.getElementById('kpi_impact_projects')) document.getElementById('kpi_impact_projects').value = data.impact_data.projects;
        }

        if (data.skill_data) {
            if (data.skill_data.trainings && document.getElementById('kpi_skill_official_trainings')) document.getElementById('kpi_skill_official_trainings').value = data.skill_data.trainings;
            if (data.skill_data.trainers && document.getElementById('kpi_skill_trainers')) document.getElementById('kpi_skill_trainers').value = data.skill_data.trainers;
        }

        if (data.national_events_data) {
            if (data.national_events_data.hosting && document.getElementById('kpi_nat_hosting')) document.getElementById('kpi_nat_hosting').value = data.national_events_data.hosting;
            if (data.national_events_data.delegates && document.getElementById('kpi_nat_delegates')) document.getElementById('kpi_nat_delegates').value = data.national_events_data.delegates;
        }

        if (data.intl_events_data) {
            if (data.intl_events_data.delegates && document.getElementById('kpi_intl_delegates')) document.getElementById('kpi_intl_delegates').value = data.intl_events_data.delegates;
        }

        if (data.branding_data) {
            if (data.branding_data.website && document.getElementById('kpi_brand_website')) document.getElementById('kpi_brand_website').value = data.branding_data.website;
            if (data.branding_data.socmed && document.getElementById('kpi_brand_socmed')) document.getElementById('kpi_brand_socmed').value = data.branding_data.socmed;
            if (data.branding_data.media && document.getElementById('kpi_brand_media')) document.getElementById('kpi_brand_media').value = data.branding_data.media;
        }

        if (data.awarding_data) {
            if (data.awarding_data.local && document.getElementById('kpi_award_local')) document.getElementById('kpi_award_local').value = data.awarding_data.local;
            if (data.awarding_data.submissions && document.getElementById('kpi_award_submissions')) document.getElementById('kpi_award_submissions').value = data.awarding_data.submissions;
        }

        if (data.misc_data) {
            if (data.misc_data.fav_members && document.getElementById('kpi_misc_fav_members')) document.getElementById('kpi_misc_fav_members').value = data.misc_data.fav_members;
            if (data.misc_data.best_member && document.getElementById('kpi_misc_best_member')) document.getElementById('kpi_misc_best_member').value = data.misc_data.best_member;
            if (data.misc_data.nvp_rating && document.getElementById('kpi_misc_nvp_rating')) document.getElementById('kpi_misc_nvp_rating').value = data.misc_data.nvp_rating;
        }

        kpiFormDirty = false;
        applyReadOnlyModeForNVP();
    } catch (err) {
        console.error("Gagal memuat draft KPI form:", err);
    }
}

// ==========================================
// 6. HANDLE KPI SUBMIT & SAVE DRAFT
// ==========================================
async function sendKpiFormData(statusVal) {
    if (isReadOnlyObserverRole()) {
        alert("Akses Read-Only: Role NVP/NBOD tidak dapat mengubah atau mengirim data KPI.");
        return;
    }

    const payload = {
        chapter_name: state.currentChapter,
        year: 2026,
        membership_data: {
            lbod_status_score: parseInt(document.getElementById('kpi_lbod_status')?.value || 0),
            declare_status_score: parseInt(document.getElementById('kpi_declare_status')?.value || 0),
            declared_count: parseInt(document.getElementById('kpi_declared_count')?.value || 0),
            dues_status_score: parseInt(document.getElementById('kpi_dues_status')?.value || 0),
            dues_amount: document.getElementById('kpi_dues_amount')?.value.trim() || '',
            has_database_score: parseInt(document.getElementById('kpi_has_database')?.value || 0),
            database_url: document.getElementById('kpi_database_url')?.value.trim() || ''
        },
        legality_data: {
            adart: !!document.getElementById('kpi_leg_adart')?.checked,
            notaris: !!document.getElementById('kpi_leg_notaris')?.checked,
            sk: !!document.getElementById('kpi_leg_sk')?.checked,
            npwp: !!document.getElementById('kpi_leg_npwp')?.checked,
            bank: !!document.getElementById('kpi_leg_bank')?.checked,
            pajak: !!document.getElementById('kpi_leg_pajak')?.checked,
            keuangan: !!document.getElementById('kpi_leg_keuangan')?.checked,
            audit: !!document.getElementById('kpi_leg_audit')?.checked,
            folder_url: document.getElementById('kpi_legality_folder_url')?.value.trim() || ''
        },
        poa_data: {
            time_score: parseInt(document.getElementById('kpi_poa_time')?.value || 0),
            pct: parseInt(document.getElementById('kpi_poa_pct')?.value || 0),
            strategic_plan_desc: document.getElementById('kpi_strategic_plan_desc')?.value.trim() || ''
        },
        impact_data: {
            needs: document.getElementById('kpi_impact_needs')?.value.trim() || '',
            projects: document.getElementById('kpi_impact_projects')?.value.trim() || ''
        },
        skill_data: {
            trainings: document.getElementById('kpi_skill_official_trainings')?.value.trim() || '',
            trainers: document.getElementById('kpi_skill_trainers')?.value.trim() || ''
        },
        national_events_data: {
            hosting: document.getElementById('kpi_nat_hosting')?.value.trim() || '',
            delegates: document.getElementById('kpi_nat_delegates')?.value.trim() || ''
        },
        intl_events_data: {
            delegates: document.getElementById('kpi_intl_delegates')?.value.trim() || ''
        },
        branding_data: {
            website: document.getElementById('kpi_brand_website')?.value.trim() || '',
            socmed: document.getElementById('kpi_brand_socmed')?.value.trim() || '',
            media: document.getElementById('kpi_brand_media')?.value.trim() || ''
        },
        awarding_data: {
            local: document.getElementById('kpi_award_local')?.value.trim() || '',
            submissions: document.getElementById('kpi_award_submissions')?.value.trim() || ''
        },
        misc_data: {
            fav_members: document.getElementById('kpi_misc_fav_members')?.value.trim() || '',
            best_member: document.getElementById('kpi_misc_best_member')?.value.trim() || '',
            nvp_rating: parseInt(document.getElementById('kpi_misc_nvp_rating')?.value || 100)
        },
        status: statusVal
    };

    try {
        const res = await fetchAPI('/kpi/submit', {
            method: 'POST',
            body: JSON.stringify(payload)
        });
        const result = await res.json();
        if (!res.ok) throw new Error(result.detail || "Gagal menyimpan data KPI");

        kpiFormDirty = false;
        if (statusVal === 'Draft') {
            alert("Draft Formulir KPI Self-Assessment berhasil disimpan!");
        } else {
            alert("Formulir KPI Self-Assessment 2026 berhasil dikirim!");
        }

        resetTabCache();
        if (window.loadData) window.loadData();
    } catch (err) {
        alert("Error: " + err.message);
    }
}

export function saveKpiDraft(e) {
    if (e) e.preventDefault();
    sendKpiFormData('Draft');
}

export function submitKpiFinal(e) {
    if (e) e.preventDefault();
    sendKpiFormData('Submitted');
}

export function handleKPISubmit(e) {
    if (e) e.preventDefault();
    submitKpiFinal(e);
}

// ==========================================
// 7. EVENT LISTENER OTOMATIS UNTUK MOBILE DRAWER
// ==========================================
document.addEventListener('DOMContentLoaded', () => {
    bindKpiDirtyWatcher();

    const btn = document.getElementById('nh-mobileMenuBtn');
    const drawer = document.getElementById('mobileDrawer');
    const closeBtn = document.getElementById('closeMobileMenu');
    const backdrop = document.getElementById('mobileBackdrop');

    if (btn && drawer) {
        btn.addEventListener('click', (e) => {
            e.preventDefault();
            drawer.classList.toggle('hidden');
        });
    }

    if (closeBtn && drawer) {
        closeBtn.addEventListener('click', (e) => {
            e.preventDefault();
            drawer.classList.add('hidden');
        });
    }

    if (backdrop && drawer) {
        backdrop.addEventListener('click', (e) => {
            e.preventDefault();
            drawer.classList.add('hidden');
        });
    }
});

// BIND HELPER GLOBAL (UNTUK ONCLICK HTML)
window.loadChapters = loadChapters;
window.applyReadOnlyModeForNVP = applyReadOnlyModeForNVP;
window.switchTab = switchTab;
window.openNewTicketModal = openNewTicketModal;
window.closeNewTicketModal = closeNewTicketModal;
window.changeChapter = changeChapter;
window.resetTabCache = resetTabCache;
window.restoreActiveTab = restoreActiveTab;
window.switchKpiTab = switchKpiTab;
window.toggleKpiSection = toggleKpiSection;
window.loadChapterKpiFormData = loadChapterKpiFormData;
window.saveKpiDraft = saveKpiDraft;
window.submitKpiFinal = submitKpiFinal;
window.handleKPISubmit = handleKPISubmit;
window.toggleMobileMenu = toggleMobileMenu;
window.closeMobileMenuIfOpen = closeMobileMenuIfOpen;