const EVALUATOR_SUBTAB_KEY = 'jci_evaluator_active_subtab';

export async function switchAdminSubTab(subTabName) {
    // 1. Sembunyikan SEMUA panel sub-tab admin
    document.querySelectorAll('.admin-subtab-content').forEach(el => el.classList.add('hidden'));

    // 2. Reset SEMUA tombol sub-tab di sidebar
    document.querySelectorAll('.admin-subtab-btn').forEach(btn => {
        btn.classList.remove('bg-jci-blue', 'text-white', 'shadow-xs');
        btn.classList.add('text-slate-600', 'hover:bg-slate-100');
    });

    const targetContent = document.getElementById(`admin-subtab-${subTabName}`);
    const targetBtn = document.getElementById(`subtab-btn-${subTabName}`);
    const mobileSelect = document.getElementById('mobileEvaluatorSubTabSelect');

    if (targetContent) targetContent.classList.remove('hidden');
    if (targetBtn) {
        targetBtn.classList.remove('text-slate-600', 'hover:bg-slate-100');
        targetBtn.classList.add('bg-jci-blue', 'text-white', 'shadow-xs');
    }
    if (mobileSelect && mobileSelect.value !== subTabName) {
        mobileSelect.value = subTabName;
    }

    localStorage.setItem(EVALUATOR_SUBTAB_KEY, subTabName);

    // 3. Lazy-load modul hanya ketika sub-tab Evaluator terkait dibuka (non-blocking)
    try {
        if (subTabName === 'roster') {
            const mod = await import('./chapters.js');
            Object.assign(window, mod);
            mod.loadChapters?.();
        } else if (subTabName === 'standards') {
            const mod = await import('./standards-admin.js');
            Object.assign(window, mod);
            if (Array.isArray(window.standardsData)) {
                mod.renderAdminStandardsList?.(window.standardsData);
            }
        } else if (subTabName === 'audit') {
            const mod = await import('./standards-audit.js');
            Object.assign(window, mod);
            mod.renderEvaluatorPortal?.(window.chapterSubmissions || {});
        } else if (subTabName === 'kpi-audit') {
            const mod = await import('./kpi-audit.js');
            Object.assign(window, mod);
            mod.loadAdminKpiSubmissions?.();
        } else if (subTabName === 'kpi-template') {
            const mod = await import('./kpi-schema.js');
            Object.assign(window, mod);
            mod.loadKpiSchema?.();
        } else if (subTabName === 'handbooks') {
            const mod = await import('./handbooks.js');
            Object.assign(window, mod);
            mod.loadHandbooks?.();
        } else if (subTabName === 'pending-users') {
            const mod = await import('./users.js');
            Object.assign(window, mod);
            mod.loadPendingUsers?.();
        } else if (subTabName === 'users') {
            const mod = await import('./users.js');
            Object.assign(window, mod);
            await mod.loadAllUsersManagement?.();
        } else if (subTabName === 'project-builder' || subTabName === 'project-audit') {
            const mod = await import('./project-builder.js');
            Object.assign(window, mod);
            if (subTabName === 'project-builder') {
                mod.loadProjectFormBuilder?.();
            } else {
                mod.loadAdminProjectReports?.();
            }
        } else if (subTabName === 'award-jury') {
            const mod = await import('./award-jury.js?v=20261202m');
            Object.assign(window, mod);
            mod.loadJuryTokensList?.();
            mod.loadAwardJuryPanel?.();
        } else if (subTabName === 'email-blast') {
            const mod = await import('./email-blast.js?v=20261202m');
            Object.assign(window, mod);
            mod.loadReminderBlastPreview?.();
        } else if (subTabName === 'deadline-reminders') {
            if (typeof window.renderAdminDeadlineReminderCard === 'function') {
                await window.renderAdminDeadlineReminderCard();
            }
            if (typeof window.previewDeadlineRemindersWib === 'function') {
                await window.previewDeadlineRemindersWib();
            }
        } else if (subTabName === 'audit-logs') {
            const mod = await import('./audit-logs.js?v=20261202m');
            Object.assign(window, mod);
            mod.loadSecurityAuditLogs?.();
        }
    } catch (err) {
        console.error(`Gagal memuat modul sub-tab ${subTabName}:`, err);
    }
}

export async function openEvaluatorSubTab(subTabName) {
    if (typeof window.switchTab === 'function') {
        await window.switchTab('evaluator', subTabName);
    } else {
        await switchAdminSubTab(subTabName);
    }
}

export async function restoreAdminSubTab() {
    const savedTab = localStorage.getItem(EVALUATOR_SUBTAB_KEY) || 'roster';
    const target = document.getElementById(`admin-subtab-${savedTab}`) ? savedTab : 'roster';
    await switchAdminSubTab(target);
}

export function initAdminGlobals() {
    Object.assign(window, {
        switchAdminSubTab,
        openEvaluatorSubTab,
        restoreAdminSubTab
    });
}