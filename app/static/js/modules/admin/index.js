import * as chapters from './chapters.js';
import * as standardsAdmin from './standards-admin.js';
import * as standardsAudit from './standards-audit.js';
import * as kpiSchema from './kpi-schema.js';
import * as kpiAudit from './kpi-audit.js';
import * as users from './users.js';
import * as handbooks from './handbooks.js';
import * as archives from './archives.js';

export function switchAdminSubTab(subTabName) {
    document.querySelectorAll('.admin-subtab-content').forEach(el => el.classList.add('hidden'));
    document.querySelectorAll('.admin-subtab-btn').forEach(btn => {
        btn.classList.remove('bg-jci-blue', 'text-white');
        btn.classList.add('text-slate-600');
    });

    const targetContent = document.getElementById(`admin-subtab-${subTabName}`);
    const targetBtn = document.getElementById(`subtab-btn-${subTabName}`);
    const mobileSelect = document.getElementById('mobileEvaluatorSubTabSelect');

    if (targetContent) targetContent.classList.remove('hidden');
    if (targetBtn) {
        targetBtn.classList.add('bg-jci-blue', 'text-white');
        targetBtn.classList.remove('text-slate-600');
    }
    if (mobileSelect) {
        mobileSelect.value = subTabName;
    }

    if (subTabName === 'kpi-audit' && typeof kpiAudit.loadAdminKpiSubmissions === 'function') {
        kpiAudit.loadAdminKpiSubmissions();
    } else if (subTabName === 'kpi-template' && typeof kpiSchema.loadKpiSchema === 'function') {
        kpiSchema.loadKpiSchema();
    } else if (subTabName === 'handbooks' && typeof handbooks.loadHandbooks === 'function') {
        handbooks.loadHandbooks();
    } else if (subTabName === 'pending-users' && typeof users.loadPendingUsers === 'function') {
        users.loadPendingUsers();
    }
}

export function initAdminGlobals() {
    Object.assign(
        window,
        { switchAdminSubTab },
        chapters,
        standardsAdmin,
        standardsAudit,
        kpiSchema,
        kpiAudit,
        users,
        handbooks,
        archives
    );
}

export * from './chapters.js';
export * from './standards-admin.js';
export * from './standards-audit.js';
export * from './kpi-schema.js';
export * from './kpi-audit.js';
export * from './users.js';
export * from './handbooks.js';
export * from './archives.js';