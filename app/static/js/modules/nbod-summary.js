import { fetchAPI } from './api.js';
import { isNbodRole, state } from './auth.js';

let nbodFilterMode = 'ALL'; // ALL | BELOW_AVG | STAR_1 | STAR_2 | STAR_3 | STAR_4 | STAR_5
let nbodSearchText = '';
let cachedLeadList = [];
let cachedStandards = [];
let cachedSubmissions = {};
let compareSelection = []; // Maks 3 chapter
let compareResultsCache = {};

function normalizeChapterKey(name) {
    return String(name || '')
        .replace(/^JCI\s+/i, '')
        .trim()
        .toLowerCase();
}

function parseAnswersSafe(raw) {
    if (!raw) return {};
    if (typeof raw === 'object') return raw;
    try { return JSON.parse(raw); } catch (e) { return {}; }
}

async function fetchChapterProjectReports(chapName) {
    const candidates = [chapName];
    const cleanNoPrefix = String(chapName || '').replace(/^JCI\s+/i, '').trim();
    if (cleanNoPrefix && cleanNoPrefix.toLowerCase() !== String(chapName || '').trim().toLowerCase()) {
        candidates.push(cleanNoPrefix);
        candidates.push(`JCI ${cleanNoPrefix}`);
    }

    for (const candidate of candidates) {
        try {
            const res = await fetchAPI(`/project-reports/chapter/${encodeURIComponent(candidate)}`);
            if (!res || !res.ok) continue;
            const raw = await res.json();
            const list = Array.isArray(raw) ? raw : (raw.reports || raw.submissions || raw.data || []);
            if (Array.isArray(list) && list.length > 0) {
                return list;
            }
        } catch (e) {
            // Coba kandidat nama chapter berikutnya
        }
    }
    return [];
}

export function exportNbodSummaryCsv() {
    if (!Array.isArray(cachedLeadList) || !cachedLeadList.length) {
        alert('Data chapter belum tersedia untuk diekspor.');
        return;
    }

    const totalChapters = cachedLeadList.length;
    const avgNum = cachedLeadList.reduce((acc, c) => acc + Number(c.total_score || 0), 0) / totalChapters;

    const headers = [
        'No', 'Chapter', 'Total Score (pts)', 'Qualified Stars', 'Efficiency Band',
        'Efficiency', 'Network', 'Experience', 'Outreach', 'Impact', 'Status vs National Avg'
    ];
    const rows = cachedLeadList.map((c, idx) => {
        const chapName = c.chapter_name || c.name || '-';
        const score = Number(c.total_score || 0);
        const stars = Number(c.qualified_stars || 0);
        const band = c.efficiency_band || 'Standard';
        const b = c.breakdown || {};
        const vsAvg = score >= avgNum ? 'Above / Equal National Avg' : 'Below National Avg';
        return [
            idx + 1, chapName, score, `${stars} Star`, band,
            Number(b.Efficiency || 0), Number(b.Network || 0), Number(b.Experience || 0),
            Number(b.Outreach || 0), Number(b.Impact || 0), vsAvg
        ];
    });

    const csvContent = [headers, ...rows]
        .map(row => row.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(','))
        .join('\r\n');

    const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const dateStamp = new Date().toISOString().slice(0, 10);
    link.href = url;
    link.download = `JCI_Indonesia_NBOD_Full_Recap_${dateStamp}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
}

export function printNbodExecutiveReport() {
    if (!Array.isArray(cachedLeadList) || !cachedLeadList.length) {
        alert('Data chapter belum tersedia untuk dicetak.');
        return;
    }

    const totalChapters = cachedLeadList.length;
    const avgNum = cachedLeadList.reduce((acc, c) => acc + Number(c.total_score || 0), 0) / totalChapters;
    const qualifiedCount = cachedLeadList.filter(c => Number(c.qualified_stars || 0) >= 1).length;
    const printDate = new Date().toLocaleString('id-ID', {
        timeZone: 'Asia/Jakarta',
        day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit'
    });

    const rowsHtml = cachedLeadList.map((c, idx) => {
        const b = c.breakdown || {};
        return `
            <tr>
                <td>${idx + 1}</td>
                <td><strong>${c.chapter_name || c.name || '-'}</strong></td>
                <td style="text-align:right;font-weight:700;">${Number(c.total_score || 0)} pts</td>
                <td style="text-align:center;">${Number(c.qualified_stars || 0)}★</td>
                <td>${c.efficiency_band || 'Standard'}</td>
                <td style="text-align:right;">${Number(b.Efficiency || 0)}</td>
                <td style="text-align:right;">${Number(b.Network || 0)}</td>
                <td style="text-align:right;">${Number(b.Experience || 0)}</td>
                <td style="text-align:right;">${Number(b.Outreach || 0)}</td>
                <td style="text-align:right;">${Number(b.Impact || 0)}</td>
            </tr>
        `;
    }).join('');

    const win = window.open('', '_blank', 'width=1024,height=768');
    if (!win) {
        alert('Popup diblokir browser. Izinkan popup untuk mencetak laporan.');
        return;
    }

    win.document.write(`
        <!DOCTYPE html>
        <html lang="id">
        <head>
            <meta charset="UTF-8">
            <title>JCI Indonesia — NBOD Executive Recap</title>
            <style>
                body { font-family: Arial, sans-serif; color: #0f172a; margin: 24px; font-size: 11px; }
                h1 { font-size: 18px; margin: 0 0 4px 0; color: #0A2540; }
                .meta { color: #475569; margin-bottom: 16px; }
                .cards { display: flex; gap: 12px; margin-bottom: 16px; }
                .card { flex: 1; border: 1px solid #cbd5e1; border-radius: 8px; padding: 10px; background: #f8fafc; }
                .card-label { font-size: 9px; text-transform: uppercase; color: #64748b; font-weight: bold; }
                .card-val { font-size: 16px; font-weight: 800; margin-top: 4px; }
                table { width: 100%; border-collapse: collapse; margin-top: 8px; }
                th, td { border: 1px solid #cbd5e1; padding: 6px 8px; }
                th { background: #0A2540; color: #fff; font-size: 10px; text-transform: uppercase; }
                tr:nth-child(even) { background: #f8fafc; }
                @media print {
                    body { margin: 12px; }
                    .no-print { display: none; }
                }
            </style>
        </head>
        <body>
            <div class="no-print" style="margin-bottom:12px;text-align:right;">
                <button onclick="window.print()" style="padding:8px 14px;background:#0A2540;color:#fff;border:none;border-radius:6px;font-weight:bold;cursor:pointer;">
                    Cetak / Simpan PDF
                </button>
            </div>
            <h1>JCI Indonesia — Laporan Eksekutif NBOD (5-Star & KPI)</h1>
            <div class="meta">Dicetak pada: ${printDate} WIB</div>
            <div class="cards">
                <div class="card"><div class="card-label">Total Chapters</div><div class="card-val">${totalChapters}</div></div>
                <div class="card"><div class="card-label">Rata-Rata Nasional</div><div class="card-val">${avgNum.toFixed(1)} pts</div></div>
                <div class="card"><div class="card-label">Star Qualified (≥1★)</div><div class="card-val">${qualifiedCount} / ${totalChapters}</div></div>
            </div>
            <table>
                <thead>
                    <tr>
                        <th>No</th>
                        <th>Chapter</th>
                        <th>Total Skor</th>
                        <th>Bintang</th>
                        <th>Efficiency Band</th>
                        <th>Efficiency</th>
                        <th>Network</th>
                        <th>Experience</th>
                        <th>Outreach</th>
                        <th>Impact</th>
                    </tr>
                </thead>
                <tbody>${rowsHtml}</tbody>
            </table>
        </body>
        </html>
    `);
    win.document.close();
}

export async function openChapterComparisonModal() {
    if (!Array.isArray(cachedLeadList) || cachedLeadList.length < 2) {
        alert('Minimal terdapat 2 chapter untuk dibandingkan.');
        return;
    }

    if (compareSelection.length === 0) {
        compareSelection = cachedLeadList.slice(0, Math.min(3, cachedLeadList.length)).map(c => c.chapter_name || c.name);
    }

    document.getElementById('nbodChapterCompareModal')?.remove();
    const modal = document.createElement('div');
    modal.id = 'nbodChapterCompareModal';
    modal.className = 'fixed inset-0 z-[9998] bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto';
    modal.innerHTML = `
        <div class="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-5xl w-full max-h-[90vh] flex flex-col overflow-hidden text-xs">
            <div class="px-6 py-4 bg-[#0A2540] text-white flex items-center justify-between gap-3">
                <div>
                    <span class="px-2.5 py-0.5 rounded-full bg-indigo-400/20 text-indigo-200 text-[10px] font-extrabold uppercase">
                        Regional & National Radar
                    </span>
                    <h3 class="text-base font-extrabold mt-1">Perbandingan Antar-Chapter (Pilih 2–3 Chapter)</h3>
                </div>
                <button type="button" onclick="document.getElementById('nbodChapterCompareModal')?.remove()"
                    class="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer">
                    <i class="fa-solid fa-xmark text-sm"></i>
                </button>
            </div>

            <div class="px-6 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center gap-2">
                <span class="font-extrabold text-slate-700 mr-1">Pilih Chapter (Maks 3):</span>
                ${cachedLeadList.map(c => {
                    const name = c.chapter_name || c.name;
                    const checked = compareSelection.includes(name);
                    const safeName = name.replace(/'/g, "\\'");
                    return `
                        <label class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border cursor-pointer select-none ${
                            checked ? 'bg-sky-100 border-sky-400 text-sky-950 font-extrabold' : 'bg-white border-slate-200 text-slate-600'
                        }">
                            <input type="checkbox" ${checked ? 'checked' : ''} onchange="toggleCompareChapter('${safeName}', this.checked)">
                            <span>${name}</span>
                        </label>
                    `;
                }).join('')}
            </div>

            <div id="nbodCompareBody" class="p-6 overflow-y-auto flex-1">
                <div class="py-10 text-center text-slate-400">
                    <i class="fa-solid fa-spinner fa-spin mr-1.5"></i> Menyiapkan matriks perbandingan...
                </div>
            </div>
        </div>
    `;
    document.body.appendChild(modal);
    await renderChapterComparisonMatrix();
}

export async function toggleCompareChapter(chapName, isChecked) {
    if (isChecked) {
        if (compareSelection.length >= 3) {
            alert('Maksimal 3 chapter dapat dibandingkan secara bersamaan.');
            await openChapterComparisonModal();
            return;
        }
        if (!compareSelection.includes(chapName)) {
            compareSelection.push(chapName);
        }
    } else {
        compareSelection = compareSelection.filter(c => c !== chapName);
    }
    await openChapterComparisonModal();
}

async function renderChapterComparisonMatrix() {
    const bodyEl = document.getElementById('nbodCompareBody');
    if (!bodyEl) return;

    if (compareSelection.length < 2) {
        bodyEl.innerHTML = `<div class="p-8 text-center text-slate-500 font-bold">Pilih minimal 2 chapter di atas untuk melihat perbandingan berdampingan.</div>`;
        return;
    }

    const enriched = await Promise.all(compareSelection.map(async (chapName) => {
        const base = cachedLeadList.find(c => (c.chapter_name || c.name) === chapName) || {};
        if (!compareResultsCache[chapName]) {
            const enc = encodeURIComponent(chapName);
            const [subRes, kpiRes, projs] = await Promise.all([
                fetchAPI(`/submissions/${enc}`),
                fetchAPI(`/kpi/my-submission?chapter_name=${enc}&year=2026`),
                fetchChapterProjectReports(chapName)
            ]);
            const subData = subRes && subRes.ok ? await subRes.json() : [];
            const kpiData = kpiRes && kpiRes.ok ? await kpiRes.json() : null;
            const subsList = Array.isArray(subData)
                ? subData
                : Object.entries(subData || {}).map(([standard_id, val]) => ({ standard_id, ...(val || {}) }));

            compareResultsCache[chapName] = {
                approved: subsList.filter(s => String(s.status || '').toLowerCase() === 'approved').length,
                pending: subsList.filter(s => String(s.status || '').toLowerCase().includes('pending')).length,
                revision: subsList.filter(s => String(s.status || '').toLowerCase().includes('revision')).length,
                kpiStatus: kpiData?.status || 'Belum Diisi',
                kpiScore: kpiData?.evaluator_score ?? 0,
                projectsCount: projs.length
            };
        }
        return { chapName, base, stats: compareResultsCache[chapName] };
    }));

    const metrics = [
        { label: 'Total Skor', render: e => `<span class="text-sm font-black text-jci-blue">${Number(e.base.total_score || 0)} pts</span>` },
        { label: 'Qualified Stars', render: e => `<span class="font-extrabold text-amber-600">${Number(e.base.qualified_stars || 0)}★ (${e.base.efficiency_band || 'Standard'})</span>` },
        { label: 'Pilar Efficiency', render: e => `${Number(e.base.breakdown?.Efficiency || 0)} pts` },
        { label: 'Pilar Network', render: e => `${Number(e.base.breakdown?.Network || 0)} pts` },
        { label: 'Pilar Experience', render: e => `${Number(e.base.breakdown?.Experience || 0)} pts` },
        { label: 'Pilar Outreach', render: e => `${Number(e.base.breakdown?.Outreach || 0)} pts` },
        { label: 'Pilar Impact', render: e => `${Number(e.base.breakdown?.Impact || 0)} pts` },
        { label: 'Standards Approved', render: e => `<span class="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold">${e.stats.approved}</span>` },
        { label: 'Standards Pending', render: e => `<span class="px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-bold">${e.stats.pending}</span>` },
        { label: 'Perlu Revisi', render: e => `<span class="px-2 py-0.5 rounded bg-rose-100 text-rose-800 font-bold">${e.stats.revision}</span>` },
        { label: 'Status & Skor KPI', render: e => `<strong>${e.stats.kpiStatus}</strong> (${e.stats.kpiScore} pts)` },
        { label: 'Project Reports', render: e => `<strong>${e.stats.projectsCount}</strong> laporan` }
    ];

    bodyEl.innerHTML = `
        <div class="overflow-x-auto rounded-2xl border border-slate-200">
            <table class="w-full text-left border-collapse">
                <thead>
                    <tr class="bg-slate-100 border-b border-slate-200">
                        <th class="p-3.5 text-[11px] font-extrabold uppercase text-slate-600 w-48">Indikator Evaluasi</th>
                        ${enriched.map(e => `<th class="p-3.5 text-sm font-extrabold text-slate-900">${e.chapName}</th>`).join('')}
                    </tr>
                </thead>
                <tbody class="divide-y divide-slate-100">
                    ${metrics.map(m => `
                        <tr class="hover:bg-slate-50/70">
                            <td class="p-3 font-bold text-slate-600 bg-slate-50/50">${m.label}</td>
                            ${enriched.map(e => `<td class="p-3 text-slate-800">${m.render(e)}</td>`).join('')}
                        </tr>
                    `).join('')}
                </tbody>
            </table>
        </div>
    `;
}

export function renderNbodExecutiveSummary(leadList = [], standardsData = [], chapterSubmissions = {}) {
    const container = document.getElementById('nbodExecutiveSummaryContainer');
    if (!container) return;

    if (!isNbodRole()) {
        container.classList.add('hidden');
        container.innerHTML = '';
        return;
    }

    if (Array.isArray(leadList) && leadList.length > 0) {
        cachedLeadList = leadList;
    }
    if (Array.isArray(standardsData) && standardsData.length > 0) {
        cachedStandards = standardsData;
    }
    if (chapterSubmissions && typeof chapterSubmissions === 'object') {
        cachedSubmissions = chapterSubmissions;
    }

    const activeLeadList = (Array.isArray(leadList) && leadList.length > 0) ? leadList : cachedLeadList;
    const activeStandards = (Array.isArray(standardsData) && standardsData.length > 0) ? standardsData : cachedStandards;
    const activeSubmissions = (chapterSubmissions && Object.keys(chapterSubmissions).length > 0)
        ? chapterSubmissions
        : cachedSubmissions;

    const totalChapters = activeLeadList.length;
    const avgNum = totalChapters
        ? activeLeadList.reduce((acc, c) => acc + Number(c.total_score || 0), 0) / totalChapters
        : 0;
    const avgScore = avgNum.toFixed(1);
    const qualifiedCount = activeLeadList.filter(c => Number(c.qualified_stars || 0) >= 1).length;
    const belowAvgCount = activeLeadList.filter(c => Number(c.total_score || 0) < avgNum).length;
    const totalSubmissions = Array.isArray(activeSubmissions)
        ? activeSubmissions.length
        : Object.keys(activeSubmissions || {}).length;
    const totalStandards = Array.isArray(activeStandards) ? activeStandards.length : 0;

    const currentClean = normalizeChapterKey(state.currentChapter);

    const filteredList = activeLeadList.filter(c => {
        const chapName = c.chapter_name || c.name || '';
        const score = Number(c.total_score || 0);
        const stars = Number(c.qualified_stars || 0);

        if (nbodFilterMode === 'BELOW_AVG' && !(score < avgNum)) return false;
        if (nbodFilterMode === 'STAR_1' && stars < 1) return false;
        if (nbodFilterMode === 'STAR_2' && stars < 2) return false;
        if (nbodFilterMode === 'STAR_3' && stars < 3) return false;
        if (nbodFilterMode === 'STAR_4' && stars < 4) return false;
        if (nbodFilterMode === 'STAR_5' && stars < 5) return false;

        if (nbodSearchText.trim()) {
            const q = nbodSearchText.trim().toLowerCase();
            if (!chapName.toLowerCase().includes(q)) return false;
        }
        return true;
    });

    const chapterCardsHtml = filteredList.map(c => {
        const chapName = c.chapter_name || c.name || '-';
        const chapClean = normalizeChapterKey(chapName);
        const isSelected = chapClean === currentClean;
        const safeChap = chapName.replace(/'/g, "\\'");
        const stars = Number(c.qualified_stars || 0);
        const score = Number(c.total_score || 0);

        return `
            <div class="p-3 rounded-xl border transition flex flex-col justify-between gap-2.5 ${
                isSelected
                    ? 'bg-sky-50 border-sky-500 ring-2 ring-sky-400/50 shadow-2xs'
                    : 'bg-white border-slate-200 hover:border-sky-300'
            }">
                <button type="button" onclick="selectNbodChapter('${safeChap}')"
                    class="text-left cursor-pointer flex items-start justify-between gap-2">
                    <div class="min-w-0">
                        <div class="flex items-center gap-1.5 flex-wrap">
                            <span class="text-xs font-extrabold text-slate-900 truncate">${chapName}</span>
                            ${isSelected ? '<span class="px-1.5 py-0.5 rounded bg-sky-600 text-white text-[9px] font-extrabold shrink-0">AKTIF</span>' : ''}
                        </div>
                        <div class="text-[10px] text-slate-500 truncate mt-0.5">${c.efficiency_band || 'Standard'} • ${stars}★</div>
                    </div>
                    <span class="px-2 py-1 rounded-lg text-xs font-black shrink-0 ${
                        score >= avgNum ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                    }">${score} pts</span>
                </button>

                <div class="pt-2 border-t border-slate-100 flex items-center justify-between gap-2 text-[10px]">
                    <button type="button" onclick="selectNbodChapter('${safeChap}')"
                        class="font-bold text-slate-600 hover:text-sky-700 cursor-pointer">
                        <i class="fa-solid fa-gauge-high mr-1"></i>Dashboard
                    </button>
                    <button type="button" onclick="openNbodChapterReportModal('${safeChap}')"
                        class="px-2 py-1 rounded-lg bg-sky-100/80 hover:bg-sky-200 text-sky-900 font-extrabold cursor-pointer">
                        <i class="fa-solid fa-folder-open mr-1"></i>Standards, KPI & Project
                    </button>
                </div>
            </div>
        `;
    }).join('');

    const filterOptions = [
        { key: 'ALL', label: 'Semua' },
        { key: 'BELOW_AVG', label: 'Di Bawah Rata-Rata' },
        { key: 'STAR_1', label: '1★+' },
        { key: 'STAR_2', label: '2★+' },
        { key: 'STAR_3', label: '3★+' },
        { key: 'STAR_4', label: '4★+' },
        { key: 'STAR_5', label: '5★' }
    ];

    const filterBtnsHtml = filterOptions.map(opt => {
        const active = nbodFilterMode === opt.key;
        return `
            <button type="button" onclick="setNbodChapterFilter('${opt.key}')"
                class="px-2.5 py-1 rounded-lg text-[10px] font-extrabold cursor-pointer transition ${
                    active ? 'bg-sky-700 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }">${opt.label}</button>
        `;
    }).join('');

    container.classList.remove('hidden');
    container.innerHTML = `
        <div class="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs space-y-4">
            <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                    <span class="px-2.5 py-0.5 rounded-full bg-sky-50 text-sky-700 text-[10px] font-extrabold uppercase">
                        NBOD Executive Overview
                    </span>
                    <h3 class="text-sm font-extrabold text-slate-900 mt-1">
                        Ringkasan Progress & Laporan Seluruh Chapter (Read-Only)
                    </h3>
                </div>
                <div class="flex flex-wrap items-center gap-2">
                    <span class="text-[11px] text-slate-500 mr-1">
                        Chapter aktif (<strong>${state.currentChapter}</strong>): <strong>${totalSubmissions}</strong> submission / <strong>${totalStandards}</strong> standar
                    </span>
                    <button type="button" onclick="openChapterComparisonModal()"
                        class="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-extrabold shadow-2xs cursor-pointer transition inline-flex items-center gap-1.5">
                        <i class="fa-solid fa-code-compare"></i> Bandingkan Chapter
                    </button>
                    <button type="button" onclick="exportNbodSummaryCsv()"
                        class="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-extrabold shadow-2xs cursor-pointer transition inline-flex items-center gap-1.5">
                        <i class="fa-solid fa-file-csv"></i> Export CSV
                    </button>
                    <button type="button" onclick="printNbodExecutiveReport()"
                        class="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-[11px] font-extrabold shadow-2xs cursor-pointer transition inline-flex items-center gap-1.5">
                        <i class="fa-solid fa-print"></i> Cetak / PDF
                    </button>
                </div>
            </div>

            <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div class="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                    <span class="text-[10px] font-bold uppercase text-slate-400">Total Chapters</span>
                    <div class="text-xl font-black text-slate-900 mt-1">${totalChapters}</div>
                </div>
                <div class="p-3.5 rounded-xl bg-sky-50/70 border border-sky-200/70">
                    <span class="text-[10px] font-bold uppercase text-sky-700">National Avg Score</span>
                    <div class="text-xl font-black text-sky-900 mt-1">${avgScore} pts</div>
                </div>
                <div class="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200/70">
                    <span class="text-[10px] font-bold uppercase text-emerald-700">Star Qualified (≥1★)</span>
                    <div class="text-xl font-black text-emerald-900 mt-1">${qualifiedCount} / ${totalChapters}</div>
                </div>
                <div class="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200/70">
                    <span class="text-[10px] font-bold uppercase text-amber-700">Below National Avg</span>
                    <div class="text-xl font-black text-amber-900 mt-1">${belowAvgCount} Chapters</div>
                </div>
            </div>

            <div class="space-y-2.5 pt-1">
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <span class="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                        Daftar Chapter (${filteredList.length} / ${totalChapters}):
                    </span>
                    <div class="flex flex-wrap items-center gap-1.5">
                        <input type="text" id="nbodChapterSearch" value="${nbodSearchText}"
                            oninput="setNbodChapterSearch(this.value)"
                            placeholder="Cari chapter..."
                            class="px-2.5 py-1 bg-slate-50 border border-slate-200 rounded-lg text-[11px] focus:outline-none focus:border-sky-500">
                        ${filterBtnsHtml}
                    </div>
                </div>

                <div class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-2.5">
                    ${chapterCardsHtml || '<p class="text-xs text-slate-400 col-span-full py-2">Tidak ada chapter yang cocok dengan filter.</p>'}
                </div>
            </div>
        </div>
    `;
}

export function selectNbodChapter(chapName) {
    if (!chapName) return;
    ['chapterSelect', 'headerChapterSelect'].forEach(id => {
        const sel = document.getElementById(id);
        if (sel) sel.value = chapName;
    });
    if (typeof window.changeChapter === 'function') {
        window.changeChapter(chapName);
    }
}

export function setNbodChapterFilter(mode) {
    nbodFilterMode = mode || 'ALL';
    renderNbodExecutiveSummary(cachedLeadList, cachedStandards, cachedSubmissions);
}

export function setNbodChapterSearch(val) {
    nbodSearchText = val || '';
    renderNbodExecutiveSummary(cachedLeadList, cachedStandards, cachedSubmissions);
}

export async function openNbodChapterReportModal(chapName) {
    document.getElementById('nbodChapterInspectorModal')?.remove();

    const modal = document.createElement('div');
    modal.id = 'nbodChapterInspectorModal';
    modal.className = 'fixed inset-0 z-[9998] bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto';
    modal.innerHTML = `
        <div class="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-4xl w-full max-h-[88vh] flex flex-col overflow-hidden text-xs">
            <div class="px-6 py-4 bg-[#0A2540] text-white flex items-center justify-between gap-3">
                <div>
                    <span class="px-2.5 py-0.5 rounded-full bg-sky-400/20 text-sky-300 text-[10px] font-extrabold uppercase">
                        NBOD Read-Only Chapter Inspector
                    </span>
                    <h3 class="text-base font-extrabold mt-1">${chapName}</h3>
                </div>
                <button type="button" onclick="document.getElementById('nbodChapterInspectorModal')?.remove()"
                    class="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer">
                    <i class="fa-solid fa-xmark text-sm"></i>
                </button>
            </div>

            <div id="nbodInspectorReadinessBar" class="px-6 py-2.5 bg-sky-50/70 border-b border-slate-200 text-[11px] text-slate-600 hidden"></div>

            <div class="px-6 pt-3 border-b border-slate-200 bg-slate-50 flex items-center gap-2">
                <button type="button" id="nbodInspTab-standards" onclick="switchNbodInspectorTab('standards')"
                    class="nbod-insp-tab px-3.5 py-2 rounded-t-xl font-extrabold bg-white text-sky-800 border-t border-x border-slate-200 cursor-pointer">
                    <i class="fa-solid fa-list-check mr-1"></i> Standards
                </button>
                <button type="button" id="nbodInspTab-kpi" onclick="switchNbodInspectorTab('kpi')"
                    class="nbod-insp-tab px-3.5 py-2 rounded-t-xl font-bold text-slate-600 hover:text-slate-900 cursor-pointer">
                    <i class="fa-solid fa-clipboard-check mr-1"></i> KPI Self-Assessment
                </button>
                <button type="button" id="nbodInspTab-projects" onclick="switchNbodInspectorTab('projects')"
                    class="nbod-insp-tab px-3.5 py-2 rounded-t-xl font-bold text-slate-600 hover:text-slate-900 cursor-pointer">
                    <i class="fa-solid fa-file-lines mr-1"></i> Project Reports
                </button>
            </div>

            <div id="nbodInspectorBody" class="p-6 overflow-y-auto flex-1 space-y-3">
                <div class="py-10 text-center text-slate-400">
                    <i class="fa-solid fa-spinner fa-spin mr-1.5"></i> Memuat data Standards, KPI & Project Reports untuk ${chapName}...
                </div>
            </div>
        </div>
    `;
    document.body.appendChild(modal);

    try {
        const encChap = encodeURIComponent(chapName);
        const [subRes, kpiRes, projList] = await Promise.all([
            fetchAPI(`/submissions/${encChap}`),
            fetchAPI(`/kpi/my-submission?chapter_name=${encChap}&year=2026`),
            fetchChapterProjectReports(chapName)
        ]);

        const subData = subRes && subRes.ok ? await subRes.json() : [];
        const kpiData = kpiRes && kpiRes.ok ? await kpiRes.json() : null;

        const subsList = Array.isArray(subData)
            ? subData
            : Object.entries(subData || {}).map(([standard_id, val]) => ({ standard_id, ...(val || {}) }));

        const readinessBar = document.getElementById('nbodInspectorReadinessBar');
        if (readinessBar) {
            const approvedCnt = subsList.filter(s => String(s.status || '').toLowerCase() === 'approved').length;
            const pendingCnt = subsList.filter(s => String(s.status || '').toLowerCase().includes('pending')).length;
            const revCnt = subsList.filter(s => String(s.status || '').toLowerCase().includes('revision')).length;
            const kpiStatus = kpiData?.status || 'Belum Diisi';

            readinessBar.classList.remove('hidden');
            readinessBar.innerHTML = `
                <div class="flex flex-wrap items-center gap-3">
                    <span class="font-extrabold text-slate-800">Ringkasan Kesiapan:</span>
                    <span class="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold">Approved: ${approvedCnt}</span>
                    <span class="px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-bold">Pending: ${pendingCnt}</span>
                    ${revCnt > 0 ? `<span class="px-2 py-0.5 rounded bg-rose-100 text-rose-800 font-bold">Perlu Revisi: ${revCnt}</span>` : ''}
                    <span class="px-2 py-0.5 rounded bg-sky-100 text-sky-800 font-bold">KPI: ${kpiStatus}</span>
                    <span class="px-2 py-0.5 rounded bg-indigo-100 text-indigo-800 font-bold">Projects: ${projList.length}</span>
                </div>
            `;
        }

        window.__nbodInspectorStore = { chapName, subsList, kpiData, projList };
        switchNbodInspectorTab('standards');
    } catch (err) {
        const bodyEl = document.getElementById('nbodInspectorBody');
        if (bodyEl) {
            bodyEl.innerHTML = `<div class="p-4 rounded-xl bg-rose-50 text-rose-700 font-bold">Gagal memuat detail chapter: ${err.message}</div>`;
        }
    }
}

export function switchNbodInspectorTab(tabKey) {
    const store = window.__nbodInspectorStore;
    const bodyEl = document.getElementById('nbodInspectorBody');
    if (!store || !bodyEl) return;

    document.querySelectorAll('.nbod-insp-tab').forEach(btn => {
        btn.className = 'nbod-insp-tab px-3.5 py-2 rounded-t-xl font-bold text-slate-600 hover:text-slate-900 cursor-pointer';
    });
    const activeBtn = document.getElementById(`nbodInspTab-${tabKey}`);
    if (activeBtn) {
        activeBtn.className = 'nbod-insp-tab px-3.5 py-2 rounded-t-xl font-extrabold bg-white text-sky-800 border-t border-x border-slate-200 cursor-pointer';
    }

    if (tabKey === 'standards') {
        if (!store.subsList.length) {
            bodyEl.innerHTML = `<p class="text-slate-400 italic py-6 text-center">Belum ada submission standar untuk chapter ini.</p>`;
            return;
        }
        bodyEl.innerHTML = `
            <div class="overflow-x-auto rounded-2xl border border-slate-200">
                <table class="w-full text-left border-collapse">
                    <thead>
                        <tr class="bg-slate-50 border-b border-slate-200 text-[10px] font-extrabold text-slate-600 uppercase">
                            <th class="p-3">Standard</th>
                            <th class="p-3">Judul Bukti</th>
                            <th class="p-3">Status</th>
                            <th class="p-3 text-right">Skor</th>
                            <th class="p-3">Catatan Evaluator</th>
                        </tr>
                    </thead>
                    <tbody class="divide-y divide-slate-100">
                        ${store.subsList.map(s => `
                            <tr class="hover:bg-slate-50/70">
                                <td class="p-3 font-extrabold text-slate-900 whitespace-nowrap">${s.standard_id || '-'}</td>
                                <td class="p-3 text-slate-700">${s.title || '-'}</td>
                                <td class="p-3 font-bold text-sky-700 whitespace-nowrap">${s.status || 'Pending'}</td>
                                <td class="p-3 text-right font-black text-emerald-700 whitespace-nowrap">${s.score_earned ?? 0} pts</td>
                                <td class="p-3 text-slate-500">${s.evaluator_notes || '-'}</td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>
        `;
        return;
    }

    if (tabKey === 'kpi') {
        if (!store.kpiData) {
            bodyEl.innerHTML = `<p class="text-slate-400 italic py-6 text-center">Belum ada data KPI Self-Assessment untuk chapter ini.</p>`;
            return;
        }
        const aspects = [
            ['Membership', store.kpiData.membership_data],
            ['Legality', store.kpiData.legality_data],
            ['POA / Strategic Plan', store.kpiData.poa_data],
            ['Community Impact', store.kpiData.impact_data],
            ['Skill Development', store.kpiData.skill_data],
            ['National Events', store.kpiData.national_events_data],
            ['International Events', store.kpiData.intl_events_data],
            ['Branding & PR', store.kpiData.branding_data],
            ['Awarding', store.kpiData.awarding_data],
            ['Miscellaneous', store.kpiData.misc_data]
        ];
        bodyEl.innerHTML = `
            <div class="flex flex-wrap items-center justify-between gap-2 p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                <div>
                    <span class="text-[10px] font-bold uppercase text-slate-400">Status KPI</span>
                    <div class="font-extrabold text-slate-900">${store.kpiData.status || 'Draft'}</div>
                </div>
                <div>
                    <span class="text-[10px] font-bold uppercase text-slate-400">Evaluator Score</span>
                    <div class="font-black text-emerald-700">${store.kpiData.evaluator_score ?? 0} pts</div>
                </div>
                <div class="max-w-md">
                    <span class="text-[10px] font-bold uppercase text-slate-400">Feedback Evaluator</span>
                    <div class="text-slate-600">${store.kpiData.evaluator_feedback || '-'}</div>
                </div>
            </div>
            <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
                ${aspects.map(([label, val]) => `
                    <div class="p-3 rounded-xl border border-slate-200 bg-white">
                        <div class="font-extrabold text-slate-800 mb-1">${label}</div>
                        <pre class="text-[11px] text-slate-600 whitespace-pre-wrap break-words bg-slate-50 p-2 rounded-lg">${val ? JSON.stringify(val, null, 2) : 'Belum diisi'}</pre>
                    </div>
                `).join('')}
            </div>
        `;
        return;
    }

    if (tabKey === 'projects') {
        if (!store.projList.length) {
            bodyEl.innerHTML = `<p class="text-slate-400 italic py-6 text-center">Belum ada Project Report yang disubmit chapter ini.</p>`;
            return;
        }
        bodyEl.innerHTML = store.projList.map(p => {
            const ans = parseAnswersSafe(p.answers_json);
            const catLabel = p.award_category || ans._selected_category || '';
            return `
                <div class="p-4 rounded-2xl border border-slate-200 bg-white space-y-2">
                    <div class="flex flex-wrap items-start justify-between gap-2">
                        <div>
                            <div class="flex items-center gap-1.5 flex-wrap">
                                <span class="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 text-[10px] font-extrabold">${p.status || 'Submitted'}</span>
                                ${catLabel ? `<span class="px-2 py-0.5 rounded bg-sky-50 text-sky-700 text-[10px] font-bold">${catLabel}</span>` : ''}
                                ${p.apply_national_convention ? `<span class="px-2 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-extrabold">Nominasi Award</span>` : ''}
                            </div>
                            <h4 class="text-sm font-extrabold text-slate-900 mt-1">${p.project_title || p.title || 'Untitled Project'}</h4>
                        </div>
                        <span class="font-black text-emerald-700">${p.evaluator_score ?? 0} pts</span>
                    </div>
                    ${p.award_pitch ? `<p class="text-slate-600 italic bg-amber-50/60 p-2.5 rounded-xl">"${p.award_pitch}"</p>` : ''}
                    ${p.evaluator_notes ? `<p class="text-slate-500"><strong>Catatan Assessor:</strong> ${p.evaluator_notes}</p>` : ''}
                </div>
            `;
        }).join('');
    }
}

window.renderNbodExecutiveSummary = renderNbodExecutiveSummary;
window.exportNbodSummaryCsv = exportNbodSummaryCsv;
window.printNbodExecutiveReport = printNbodExecutiveReport;
window.openChapterComparisonModal = openChapterComparisonModal;
window.toggleCompareChapter = toggleCompareChapter;
window.selectNbodChapter = selectNbodChapter;
window.setNbodChapterFilter = setNbodChapterFilter;
window.setNbodChapterSearch = setNbodChapterSearch;
window.openNbodChapterReportModal = openNbodChapterReportModal;
window.switchNbodInspectorTab = switchNbodInspectorTab;