import { fetchAPI } from '../api.js';

export async function loadSecurityAuditLogs(retryCount = 0) {
    const tbody = document.getElementById('auditLogsTableBody');
    if (!tbody) return;

    const filterType = document.getElementById('auditLogTypeFilter')?.value || 'ALL';
    try {
        const res = await fetchAPI(`/governance/audit-logs?action_type=${filterType}`);
        if (!res || !res.ok) {
            if (retryCount < 2) setTimeout(() => loadSecurityAuditLogs(retryCount + 1), 400);
            return;
        }
        const logs = await res.json();

        if (!logs.length) {
            tbody.innerHTML = `<tr><td colspan="4" class="p-6 text-center text-xs text-slate-400">Belum ada catatan aktivitas pada Audit Trail.</td></tr>`;
            return;
        }

        tbody.innerHTML = logs.map(l => {
            const dt = new Date(l.created_at).toLocaleString('id-ID', {
                day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'
            });
            return `
                <tr class="hover:bg-slate-50">
                    <td class="p-3 text-[11px] text-slate-500 whitespace-nowrap">${dt}</td>
                    <td class="p-3 text-xs font-bold text-slate-800">${l.actor_name} <span class="text-[10px] text-slate-400">(${l.actor_role})</span></td>
                    <td class="p-3"><span class="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-extrabold">${l.action_type}</span></td>
                    <td class="p-3 text-xs text-slate-600"><strong class="text-slate-800">${l.target_entity}:</strong> ${l.details}</td>
                </tr>
            `;
        }).join('');
    } catch (err) {
        console.error('Gagal memuat audit logs:', err);
    }
}

window.loadSecurityAuditLogs = loadSecurityAuditLogs;