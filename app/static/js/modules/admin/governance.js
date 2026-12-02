import { fetchAPI } from '../api.js';
import { isAdminRole, isNvpRole } from '../auth.js';

let isBlindMode = true;

// ==========================================
// 1. MANAJEMEN MAGIC TOKEN JURI EKSTERNAL
// ==========================================
export async function loadJuryTokensList(retryCount = 0) {
    const container = document.getElementById('juryTokensListContainer');
    if (!container) return;

    try {
        const res = await fetchAPI('/governance/jury-tokens');
        if (!res || !res.ok) {
            if (retryCount < 2) {
                setTimeout(() => loadJuryTokensList(retryCount + 1), 400);
            }
            return;
        }
        const tokens = await res.json();

        if (!tokens.length) {
            container.innerHTML = `<p class="py-2 text-slate-400">Belum ada tautan token juri yang dibuat.</p>`;
            return;
        }

        container.innerHTML = tokens.map(t => {
            const shareUrl = `${window.location.origin}/governance/jury-portal/${t.token}`;
            return `
                <div class="py-2.5 flex flex-wrap items-center justify-between gap-2">
                    <div>
                        <span class="font-extrabold text-slate-900">${t.judge_name}</span>
                        <span class="text-slate-400 ml-1">(${t.judge_title || 'Judge'})</span>
                        <code class="ml-2 px-2 py-0.5 rounded bg-slate-100 text-indigo-700 font-bold">${t.token}</code>
                    </div>
                    <div class="flex items-center gap-2">
                        <button type="button" onclick="navigator.clipboard.writeText('${shareUrl}'); alert('Link Juri disalin:\\n${shareUrl}')"
                            class="px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold rounded-lg cursor-pointer">
                            <i class="fa-regular fa-copy mr-1"></i> Copy Link
                        </button>
                        <button type="button" onclick="toggleJuryToken(${t.id})"
                            class="px-2.5 py-1 rounded-lg font-bold cursor-pointer ${t.is_active ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'}">
                            ${t.is_active ? 'Aktif' : 'Nonaktif'}
                        </button>
                    </div>
                </div>
            `;
        }).join('');
    } catch (err) {
        console.error('Gagal memuat daftar token juri:', err);
    }
}

export async function createNewJuryToken() {
    const judge_name = document.getElementById('newJuryName')?.value.trim();
    const judge_title = document.getElementById('newJuryTitle')?.value.trim();
    if (!judge_name) return alert('Nama juri wajib diisi.');

    try {
        const res = await fetchAPI('/governance/jury-tokens', {
            method: 'POST',
            body: JSON.stringify({ judge_name, judge_title })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || 'Gagal membuat token juri');

        document.getElementById('newJuryName').value = '';
        await loadJuryTokensList();
        await loadSecurityAuditLogs();
    } catch (err) {
        alert('Error: ' + err.message);
    }
}

export async function toggleJuryToken(id) {
    try {
        await fetchAPI(`/governance/jury-tokens/${id}/toggle`, { method: 'PATCH' });
        await loadJuryTokensList();
    } catch (err) {
        alert('Error: ' + err.message);
    }
}

// ==========================================
// 2. MULTI-JURI BLIND AWARD & REKAP PEMENANG
// ==========================================
export async function loadAwardJuryPanel(retryCount = 0) {
    const poolEl = document.getElementById('awardJuryPoolContainer');
    const recapEl = document.getElementById('awardWinnersRecapContainer');
    if (!poolEl) return;

    poolEl.innerHTML = `<div class="p-6 text-center text-xs text-slate-400 bg-white rounded-2xl border border-slate-200"><i class="fa-solid fa-spinner fa-spin mr-1.5"></i>Memuat daftar nominasi award...</div>`;

    try {
        const [poolRes, recapRes] = await Promise.all([
            fetchAPI(`/governance/awards/jury-pool?blind_mode=${isBlindMode}`),
            fetchAPI('/governance/awards/winners-recap')
        ]);

        if (!poolRes || !poolRes.ok) {
            if (retryCount < 2) {
                setTimeout(() => loadAwardJuryPanel(retryCount + 1), 400);
                return;
            }
            poolEl.innerHTML = `<div class="p-6 text-center text-xs text-rose-600 bg-white rounded-2xl border border-rose-200">Gagal memuat daftar nominasi. Klik tombol <strong>Refresh</strong> di atas.</div>`;
            return;
        }

        const items = await poolRes.json();
        if (!items.length) {
            poolEl.innerHTML = `<div class="p-6 text-center text-xs text-slate-400 bg-white rounded-2xl border border-slate-200">Belum ada Project Report yang diajukan untuk National Convention Awards.</div>`;
        } else {
            poolEl.innerHTML = items.map(item => {
                const sections = item.sections_rubric || [];
                const secInputs = sections.length
                    ? sections.map(s => {
                        const prevVal = item.my_score?.section_scores?.[s.title] ?? '';
                        return `
                            <div class="flex items-center justify-between gap-2 bg-slate-50 p-2 rounded-xl border border-slate-200">
                                <span class="text-[11px] font-bold text-slate-700">${s.title} <span class="text-slate-400">(${s.weight}%)</span></span>
                                <input type="number" min="0" max="100" step="0.5" data-sec-title="${s.title}" value="${prevVal}"
                                    placeholder="0-100" class="w-20 p-1.5 text-center font-extrabold text-xs bg-white border border-slate-300 rounded-lg">
                            </div>
                        `;
                    }).join('')
                    : `<div class="flex items-center justify-between gap-2 bg-slate-50 p-2 rounded-xl border border-slate-200">
                           <span class="text-[11px] font-bold text-slate-700">Overall Award Score (100%)</span>
                           <input type="number" min="0" max="100" step="0.5" data-sec-title="Overall Score" value="${item.my_score?.total_score ?? ''}"
                               placeholder="0-100" class="w-20 p-1.5 text-center font-extrabold text-xs bg-white border border-slate-300 rounded-lg">
                       </div>`;

                const calibrationBadge = item.needs_calibration
                    ? `<span class="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 text-[10px] font-extrabold"><i class="fa-solid fa-triangle-exclamation mr-1"></i>Selisih Juri ${item.score_spread} pts</span>`
                    : '';

                return `
                    <div class="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs space-y-3" id="juryCard-${item.report_id}">
                        <div class="flex flex-wrap items-start justify-between gap-2">
                            <div>
                                <div class="flex flex-wrap items-center gap-2">
                                    <span class="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 text-[10px] font-extrabold">${item.blind_code}</span>
                                    <span class="text-[11px] font-bold text-slate-500">${item.award_category}</span>
                                    ${calibrationBadge}
                                </div>
                                <h4 class="text-sm font-extrabold text-slate-900 mt-1">${item.project_title}</h4>
                                <p class="text-[11px] font-semibold text-jci-blue">${item.chapter_name}</p>
                            </div>
                            <div class="text-right">
                                <div class="text-xs font-extrabold text-slate-900">Panel Avg: <span class="text-emerald-600">${item.avg_score} pts</span></div>
                                <div class="text-[10px] text-slate-400">${item.judge_count} Juri Menilai</div>
                            </div>
                        </div>

                        ${item.award_pitch ? `<p class="text-xs text-slate-600 bg-amber-50/60 border border-amber-200/70 p-3 rounded-xl italic">"${item.award_pitch}"</p>` : ''}

                        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                            ${secInputs}
                        </div>

                        <div class="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-2 border-t border-slate-100">
                            <input type="text" id="juryComment-${item.report_id}" value="${item.my_score?.comments || ''}"
                                placeholder="Catatan penilaian juri (opsional)..."
                                class="flex-1 p-2 bg-slate-50 border border-slate-200 rounded-xl text-xs">
                            <button type="button" onclick="saveJuryScore(${item.report_id})"
                                class="px-4 py-2 bg-jci-blue hover:bg-jci-navy text-white font-extrabold text-xs rounded-xl cursor-pointer shrink-0">
                                <i class="fa-solid fa-gavel mr-1"></i> Simpan Skor Juri
                            </button>
                        </div>
                    </div>
                `;
            }).join('');
        }

        if (recapRes && recapRes.ok && recapEl) {
            const recaps = await recapRes.json();
            if (!recaps.length) {
                recapEl.innerHTML = `<div class="p-4 text-xs text-slate-400">Belum ada data peringkat award.</div>`;
            } else {
                recapEl.innerHTML = recaps.map(cat => `
                    <div class="bg-white p-4 rounded-2xl border border-slate-200 space-y-2">
                        <h4 class="text-xs font-extrabold text-jci-navy uppercase tracking-wide">${cat.category} (${cat.total_nominees} Nominasi)</h4>
                        <div class="divide-y divide-slate-100 text-xs">
                            ${cat.rankings.map(r => `
                                <div class="py-2 flex items-center justify-between gap-2">
                                    <div class="flex items-center gap-2 min-w-0">
                                        <span class="w-6 h-6 rounded-full flex items-center justify-center font-extrabold text-[11px] ${r.rank === 1 ? 'bg-amber-400 text-slate-900' : (r.rank <= 3 ? 'bg-slate-200 text-slate-800' : 'bg-slate-100 text-slate-500')}">#${r.rank}</span>
                                        <div class="truncate">
                                            <span class="font-extrabold text-slate-900">${r.chapter_name}</span>
                                            <span class="text-slate-500"> — ${r.project_title}</span>
                                        </div>
                                    </div>
                                    <div class="flex items-center gap-2 shrink-0">
                                        <span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold ${r.predicate === 'WINNER' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'}">${r.predicate}</span>
                                        <span class="font-extrabold text-jci-blue">${r.final_score} pts</span>
                                    </div>
                                </div>
                            `).join('')}
                        </div>
                    </div>
                `).join('');
            }
        }
    } catch (err) {
        console.error('Gagal memuat panel juri:', err);
        if (retryCount < 2) {
            setTimeout(() => loadAwardJuryPanel(retryCount + 1), 400);
        }
    }
}

export function toggleBlindJudgingMode() {
    isBlindMode = !isBlindMode;
    const btn = document.getElementById('btnToggleBlindMode');
    if (btn) {
        btn.innerHTML = isBlindMode
            ? '<i class="fa-solid fa-eye-slash mr-1"></i> Blind Mode: ON'
            : '<i class="fa-solid fa-eye mr-1"></i> Blind Mode: OFF (Reveal Chapter)';
    }
    loadAwardJuryPanel();
}

export async function saveJuryScore(reportId) {
    const card = document.getElementById(`juryCard-${reportId}`);
    if (!card) return;

    const section_scores = {};
    card.querySelectorAll('input[data-sec-title]').forEach(inp => {
        section_scores[inp.dataset.secTitle] = parseFloat(inp.value || 0);
    });
    const comments = document.getElementById(`juryComment-${reportId}`)?.value || '';

    try {
        const res = await fetchAPI(`/governance/awards/${reportId}/jury-score`, {
            method: 'POST',
            body: JSON.stringify({ section_scores, comments })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || 'Gagal menyimpan skor juri');
        alert(data.message);
        await loadAwardJuryPanel();
        await loadSecurityAuditLogs();
    } catch (err) {
        alert('Error: ' + err.message);
    }
}

// ==========================================
// 3. LIVE PREVIEW & BULK REMINDER BLAST
// ==========================================
export async function loadReminderBlastPreview(retryCount = 0) {
    const mode = document.getElementById('reminderBlastMode')?.value || 'ALL_PENDING';
    const listEl = document.getElementById('reminderPreviewList');
    const countEl = document.getElementById('reminderPreviewCount');
    if (!listEl) return;

    listEl.innerHTML = `<p class="py-2 text-slate-400"><i class="fa-solid fa-spinner fa-spin mr-1"></i>Memuat daftar penerima...</p>`;

    try {
        const res = await fetchAPI(`/governance/reminders/preview?mode=${mode}`);
        if (!res || !res.ok) {
            if (retryCount < 2) {
                setTimeout(() => loadReminderBlastPreview(retryCount + 1), 400);
            }
            return;
        }
        const items = await res.json();
        if (countEl) countEl.textContent = items.length;

        if (!items.length) {
            listEl.innerHTML = `<p class="py-2 text-slate-400">Tidak ada chapter yang memenuhi kriteria kategori ini.</p>`;
            return;
        }

        listEl.innerHTML = items.map(item => `
            <label class="py-2 flex items-center justify-between gap-2 cursor-pointer">
                <div class="flex items-center gap-2 min-w-0">
                    <input type="checkbox" class="blast-chap-cb rounded text-jci-blue" value="${item.chapter_name}" checked>
                    <span class="font-extrabold text-slate-800">${item.chapter_name}</span>
                    <span class="text-slate-500 truncate">— ${item.reason}</span>
                </div>
                <span class="text-[11px] font-semibold ${item.has_email ? 'text-emerald-700' : 'text-rose-500'} shrink-0">
                    ${item.has_email ? item.pic_email : 'Email PIC belum diatur'}
                </span>
            </label>
        `).join('');
    } catch (err) {
        console.error('Gagal memuat preview blast:', err);
    }
}

export function toggleAllBlastCheckboxes(checked) {
    document.querySelectorAll('.blast-chap-cb').forEach(cb => {
        cb.checked = checked;
    });
}

export async function triggerBulkReminderBlast() {
    const mode = document.getElementById('reminderBlastMode')?.value || 'ALL_PENDING';
    const custom_message = document.getElementById('reminderBlastCustomMsg')?.value || '';
    const send_email = !!document.getElementById('reminderBlastSendEmail')?.checked;

    const selected_chapters = Array.from(document.querySelectorAll('.blast-chap-cb:checked')).map(cb => cb.value);
    if (!selected_chapters.length) {
        return alert('Pilih minimal 1 Chapter pada daftar penerima di atas.');
    }

    if (!confirm(`Kirim pengingat ke ${selected_chapters.length} Chapter terpilih?`)) return;

    try {
        const res = await fetchAPI('/governance/reminders/blast', {
            method: 'POST',
            body: JSON.stringify({ mode, custom_message, send_email, selected_chapters })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || 'Gagal mengirim pengingat');
        alert(data.message);
        await loadSecurityAuditLogs();
    } catch (err) {
        alert('Error: ' + err.message);
    }
}

// ==========================================
// 4. SECURITY AUDIT TRAIL
// ==========================================
export async function loadSecurityAuditLogs(retryCount = 0) {
    const tbody = document.getElementById('auditLogsTableBody');
    if (!tbody) return;

    const filterType = document.getElementById('auditLogTypeFilter')?.value || 'ALL';
    try {
        const res = await fetchAPI(`/governance/audit-logs?action_type=${filterType}`);
        if (!res || !res.ok) {
            if (retryCount < 2) {
                setTimeout(() => loadSecurityAuditLogs(retryCount + 1), 400);
            }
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

// ==========================================
// 5. NVP WEEKLY SUPERVISION DIGEST WIDGET
// ==========================================
export async function renderNvpWeeklyDigestWidget() {
    const container = document.getElementById('nvpWeeklyDigestContainer');
    if (!container || (!isNvpRole() && !isAdminRole())) return;

    try {
        const res = await fetchAPI('/governance/nvp/weekly-digest');
        if (!res || !res.ok) return;
        const data = await res.json();

        if (!data.chapters || !data.chapters.length) return;
        container.classList.remove('hidden');

        container.innerHTML = `
            <div class="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs space-y-4">
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <div>
                        <span class="px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[10px] font-extrabold uppercase">NVP Supervision Digest</span>
                        <h3 class="text-sm font-extrabold text-slate-900 mt-1">Benchmark Chapter Binaan vs Rata-Rata Nasional</h3>
                    </div>
                    <div class="flex items-center gap-3 text-xs">
                        <div class="px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200">
                            <span class="text-slate-500">Nasional Avg:</span>
                            <strong class="text-slate-900 ml-1">${data.national_avg_score} pts</strong>
                        </div>
                        <div class="px-3 py-1.5 rounded-xl bg-indigo-50 border border-indigo-200">
                            <span class="text-indigo-700">Binaan Avg:</span>
                            <strong class="text-indigo-900 ml-1">${data.supervised_avg_score} pts</strong>
                        </div>
                    </div>
                </div>

                <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                    ${data.chapters.map(c => {
                        const isBelowAvg = c.total_score < data.national_avg_score;
                        return `
                            <div class="p-3.5 rounded-xl border ${isBelowAvg ? 'border-amber-200 bg-amber-50/40' : 'border-slate-200 bg-slate-50/50'} space-y-1.5">
                                <div class="flex items-center justify-between">
                                    <span class="text-xs font-extrabold text-slate-900">${c.chapter_name}</span>
                                    <span class="text-xs font-extrabold ${isBelowAvg ? 'text-amber-700' : 'text-emerald-700'}">${c.total_score} pts</span>
                                </div>
                                <div class="text-[11px] text-slate-500 flex items-center justify-between">
                                    <span>${c.qualified_stars} Star • ${c.efficiency_band}</span>
                                    ${c.revision_count > 0 ? `<span class="text-rose-600 font-bold">${c.revision_count} Revisi</span>` : ''}
                                </div>
                            </div>
                        `;
                    }).join('')}
                </div>
            </div>
        `;
    } catch (err) {
        console.warn('NVP digest dilewati:', err);
    }
}

Object.assign(window, {
    loadJuryTokensList,
    createNewJuryToken,
    toggleJuryToken,
    loadAwardJuryPanel,
    toggleBlindJudgingMode,
    saveJuryScore,
    loadReminderBlastPreview,
    toggleAllBlastCheckboxes,
    triggerBulkReminderBlast,
    loadSecurityAuditLogs,
    renderNvpWeeklyDigestWidget
});