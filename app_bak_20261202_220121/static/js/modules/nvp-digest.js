import { fetchAPI } from './api.js';
import { isAdminRole, isNvpRole } from './auth.js';

export async function renderNvpWeeklyDigestWidget() {
    const container = document.getElementById('nvpWeeklyDigestContainer');
    if (!container || (!isNvpRole() && !isAdminRole())) return;

    try {
        const res = await fetchAPI('/governance/nvp/weekly-digest');
        if (!res || !res.ok) return;
        const data = await res.json();

        if (!data.chapters || !data.chapters.length) return;
        container.classList.remove('hidden');

        const isAdmin = isAdminRole();
        const belowAvgCount = data.chapters.filter(c => c.total_score < data.national_avg_score).length;
        const totalRevCount = data.chapters.reduce((acc, c) => acc + (c.revision_count || 0), 0);

        const cardsGridHtml = `
            <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 pt-2">
                ${data.chapters.map(c => {
                    const isBelowAvg = c.total_score < data.national_avg_score;
                    return `
                        <div class="p-3.5 rounded-xl border ${isBelowAvg ? 'border-amber-200 bg-amber-50/40' : 'border-slate-200 bg-slate-50/50'} space-y-1.5">
                            <div class="flex items-center justify-between gap-2">
                                <span class="text-xs font-extrabold text-slate-900 truncate">${c.chapter_name}</span>
                                <span class="text-xs font-extrabold shrink-0 ${isBelowAvg ? 'text-amber-700' : 'text-emerald-700'}">${c.total_score} pts</span>
                            </div>
                            <div class="text-[11px] text-slate-500 flex items-center justify-between">
                                <span>${c.qualified_stars} Star • ${c.efficiency_band}</span>
                                ${c.revision_count > 0 ? `<span class="text-rose-600 font-bold">${c.revision_count} Revisi</span>` : ''}
                            </div>
                            ${isAdmin ? `<div class="text-[10px] text-slate-400">NVP: <strong class="text-slate-600">${c.nvp_name}</strong></div>` : ''}
                        </div>
                    `;
                }).join('')}
            </div>
        `;

        // Untuk Admin: tampilkan sebagai Collapsible Executive Radar agar Dashboard tetap ringkas
        if (isAdmin) {
            container.innerHTML = `
                <details class="group bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
                    <summary class="p-4 sm:px-5 flex flex-wrap items-center justify-between gap-3 cursor-pointer select-none list-none hover:bg-slate-50/80 transition">
                        <div class="flex items-center gap-3">
                            <div class="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                                <i class="fa-solid fa-radar"></i>
                            </div>
                            <div>
                                <div class="flex items-center gap-2">
                                    <span class="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[10px] font-extrabold uppercase">National Supervision Radar</span>
                                    <span class="text-xs font-extrabold text-slate-900">Benchmark Seluruh Chapter (${data.chapters.length} Chapters)</span>
                                </div>
                                <p class="text-[11px] text-slate-500 mt-0.5">
                                    <strong class="text-amber-700">${belowAvgCount} Chapter</strong> di bawah rata-rata nasional (${data.national_avg_score} pts) •
                                    <strong class="text-rose-600">${totalRevCount} Revisi</strong> tertunda
                                </p>
                            </div>
                        </div>
                        <div class="flex items-center gap-2 text-xs font-extrabold text-indigo-600">
                            <span class="group-open:hidden">Lihat Sebaran Chapter</span>
                            <span class="hidden group-open:inline">Tutup Ringkasan</span>
                            <i class="fa-solid fa-chevron-down transition-transform group-open:rotate-180"></i>
                        </div>
                    </summary>
                    <div class="px-5 pb-5 border-t border-slate-100">
                        ${cardsGridHtml}
                    </div>
                </details>
            `;
            return;
        }

        // Untuk NVP: tampilkan langsung (expanded) karena hanya berisi chapter binaannya
        container.innerHTML = `
            <div class="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs space-y-3">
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
                ${cardsGridHtml}
            </div>
        `;
    } catch (err) {
        console.warn('NVP digest dilewati:', err);
    }
}

window.renderNvpWeeklyDigestWidget = renderNvpWeeklyDigestWidget;