import { fetchAPI } from './api.js';
import { state } from './auth.js';
import { getDeadlineStatus } from './calendar.js';

let currentCategoryFilter = 'ALL';
let selectedFilesQueue = [];
let submissionUrlsQueue = []; // Penampung banyak URL link bukti

/**
 * Render Pill Tombol Kategori & Sinkronisasi Dropdown Mobile/Tablet
 */
export function renderCategoryPills(standardsData = []) {
    const container = document.getElementById('categoryPillsContainer');
    const mobileSelect = document.getElementById('mobileCategorySelect');
    if (!container && !mobileSelect) return;

    const categories = ['ALL', 'EFFICIENCY', 'NETWORK', 'EXPERIENCE', 'OUTREACH', 'IMPACT'];
    const counts = { ALL: standardsData.length };
    
    categories.slice(1).forEach(cat => {
        counts[cat] = standardsData.filter(s => {
            const starVal = (s.star || s.star_category || s.category || '').toUpperCase();
            return starVal === cat;
        }).length;
    });
    
    if (container) {
        container.innerHTML = categories.map(cat => {
            const countText = counts[cat] !== undefined ? ` (${counts[cat]})` : ' (0)';
            const isActive = currentCategoryFilter === cat;
            
            return `
                <button onclick="filterCategory('${cat}')" 
                    class="px-3.5 py-2 rounded-xl font-bold text-xs transition cursor-pointer ${
                        isActive 
                            ? 'bg-jci-blue text-white shadow-md' 
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }">
                    ${cat}${countText}
                </button>
            `;
        }).join('');
    }

    if (mobileSelect) {
        mobileSelect.innerHTML = categories.map(cat => {
            const countText = counts[cat] !== undefined ? ` (${counts[cat]})` : ' (0)';
            return `<option value="${cat}" class="text-slate-900 bg-white font-bold">${cat}${countText}</option>`;
        }).join('');
        mobileSelect.value = currentCategoryFilter;
    }
}

/**
 * Handler Filter Berdasarkan Kategori
 */
export function filterCategory(cat) {
    currentCategoryFilter = String(cat).toUpperCase();

    const mobileSelect = document.getElementById('mobileCategorySelect');
    if (mobileSelect) mobileSelect.value = currentCategoryFilter;

    document.querySelectorAll('#categoryPillsContainer button').forEach(btn => {
        const btnText = btn.textContent.trim().toUpperCase();
        if (btnText.startsWith(currentCategoryFilter)) {
            btn.className = "px-3.5 py-2 rounded-xl font-bold text-xs transition cursor-pointer bg-jci-blue text-white shadow-md";
        } else {
            btn.className = "px-3.5 py-2 rounded-xl font-bold text-xs transition cursor-pointer bg-slate-100 text-slate-600 hover:bg-slate-200";
        }
    });

    if (typeof renderStandardsList === 'function' && Array.isArray(window.standardsData)) {
        renderStandardsList(window.standardsData, window.chapterSubmissions || {});
    } else if (window.loadData) {
        window.loadData();
    }
}

/**
 * Render Daftar Standar (Pemisahan tegas Card untuk Mobile & Tabel untuk Desktop)
 */
export function renderStandardsList(standardsData = [], chapterSubmissions = {}) {
    const container = document.getElementById('standardsSectionsContainer');
    const searchInput = document.getElementById('searchInput');

    if (!container) return;

    window.standardsData = standardsData;
    window.chapterSubmissions = chapterSubmissions;

    if (!Array.isArray(standardsData) || standardsData.length === 0) {
        container.innerHTML = `
            <div class="p-8 text-center text-xs text-slate-400 bg-white rounded-2xl border border-slate-200">
                Belum ada data standar yang dimuat dari database.
            </div>`;
        return;
    }

    const userRole = localStorage.getItem('userRole') || window.state?.userRole || 'user';
    const isAdmin = userRole === 'admin' || userRole === 'EVALUATOR';

    const query = searchInput ? searchInput.value.toLowerCase().trim() : '';

    const filtered = standardsData.filter(std => {
        const stdId = String(std.id || std.standard_id || std.code || '').toLowerCase();
        const stdName = String(std.name || std.title || '').toLowerCase();
        const stdStar = (std.star || std.star_category || std.category || '').toUpperCase();

        const matchesCat = (currentCategoryFilter === 'ALL') || (stdStar === currentCategoryFilter);
        const matchesSearch = !query || stdName.includes(query) || stdId.includes(query);
        return matchesCat && matchesSearch;
    });

    const grouped = {};
    filtered.forEach(std => {
        const cat = (std.star || std.star_category || std.category || 'OTHER').toUpperCase();
        if (!grouped[cat]) grouped[cat] = [];
        grouped[cat].push(std);
    });

    if (Object.keys(grouped).length === 0) {
        const rawSearchVal = searchInput ? searchInput.value.trim() : '';
        const catLabel = currentCategoryFilter || 'ALL';

        const notFoundMessage = rawSearchVal 
            ? `Tidak ditemukan standar dengan kata kunci "<strong class="text-slate-800">${rawSearchVal}</strong>" pada kategori <span class="uppercase font-bold text-jci-blue">${catLabel}</span>.`
            : `Belum ada standar terdaftar untuk kategori <span class="uppercase font-bold text-jci-blue">${catLabel}</span>.`;

        container.innerHTML = `
            <div class="p-12 text-center bg-white rounded-2xl border border-slate-200 shadow-xs space-y-3 my-4">
                <div class="w-12 h-12 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto text-lg">
                    <i class="fa-solid fa-magnifying-glass"></i>
                </div>
                <h4 class="font-extrabold text-slate-800 text-sm">Tidak Ada Standar Ditemukan</h4>
                <p class="text-xs text-slate-500 max-w-md mx-auto">${notFoundMessage}</p>
                ${rawSearchVal ? `
                    <button onclick="resetSearchStandards()" class="mt-2 px-4 py-2 bg-jci-blue hover:bg-jci-navy text-white font-bold text-xs rounded-xl shadow-xs transition cursor-pointer inline-flex items-center gap-1.5">
                        <i class="fa-solid fa-rotate-left"></i> Reset Pencarian
                    </button>
                ` : ''}
            </div>
        `;
        return;
    }

    container.innerHTML = Object.entries(grouped).map(([cat, items]) => {
        // 1. Render khusus Card untuk Mobile/Tablet (< xl)
        const cardsHtml = items.map(std => {
            const stdId = String(std.id || std.standard_id || std.code || '');
            const stdName = std.name || std.title || '';
            const stdStar = (std.star || std.star_category || std.category || cat).toUpperCase();
            const maxScore = std.max_score || std.weight || std.points || 10;
            const stdPurpose = std.purpose || std.description || std.requirement || '';
            const stdDeadline = std.deadline ? String(std.deadline).substring(0, 10) : '2026-12-31';

            const sub = chapterSubmissions[stdId] || 
                        chapterSubmissions[std.id] || 
                        Object.values(chapterSubmissions).find(s => String(s.standard_id) === stdId || String(s.id) === stdId);

            const statusUpper = sub ? String(sub.status || '').toUpperCase() : 'NOT_SUBMITTED';
            const isApproved = statusUpper === 'APPROVED';

            const statusInfo = typeof getDeadlineStatus === 'function' ? getDeadlineStatus(stdDeadline) : { isExpired: false, diffDays: 999 };
            const isExpired = statusInfo.isExpired;
            const diffDays = statusInfo.diffDays;

            let deadlineTextHtml = isExpired ? `<span class="text-rose-600 font-bold">${stdDeadline} (Expired)</span>` : `<span class="text-slate-600">${stdDeadline}</span>`;
            let statusBadge = `<span class="px-2.5 py-1 rounded-full text-[10px] font-bold bg-slate-100 text-slate-500 border border-slate-200 whitespace-nowrap">Not Submitted</span>`;
            
            if (sub) {
                if (isApproved) {
                    statusBadge = `<span class="px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300 whitespace-nowrap"><i class="fa-solid fa-circle-check mr-1"></i>Approved</span>`;
                } else if (statusUpper.includes('REVISION')) {
                    statusBadge = `<span class="px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300 whitespace-nowrap"><i class="fa-solid fa-triangle-exclamation mr-1"></i>Revision Req.</span>`;
                } else if (statusUpper.includes('REJECT')) {
                    statusBadge = `<span class="px-2.5 py-1 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-300 whitespace-nowrap"><i class="fa-solid fa-circle-xmark mr-1"></i>Rejected</span>`;
                } else {
                    statusBadge = `<span class="px-2.5 py-1 rounded-full text-[10px] font-bold bg-sky-100 text-sky-800 border border-sky-300 whitespace-nowrap"><i class="fa-solid fa-clock mr-1"></i>Under Review</span>`;
                }
            } else if (isExpired) {
                statusBadge = `<span class="px-2.5 py-1 rounded-full text-[10px] font-bold bg-slate-200 text-slate-600 border border-slate-300 whitespace-nowrap"><i class="fa-solid fa-lock mr-1"></i>Expired</span>`;
            }

            const earnedScore = isApproved ? (sub.score_earned || sub.score || maxScore) : 0;
            const safeName = stdName.replace(/'/g, "\\'").replace(/"/g, '&quot;');

            let actionBtnHtml = isApproved 
                ? `<span class="px-3 py-1.5 bg-emerald-100 text-emerald-800 font-bold text-xs rounded-xl inline-flex items-center gap-1 whitespace-nowrap"><i class="fa-solid fa-circle-check"></i> Complete</span>`
                : (isExpired && !isAdmin)
                    ? `<button disabled class="px-3.5 py-1.5 bg-slate-100 text-slate-400 border font-bold rounded-xl text-xs cursor-not-allowed whitespace-nowrap"><i class="fa-solid fa-lock"></i> Locked</button>`
                    : `<button onclick="openSubmissionModal('${stdId}', '${safeName}', '${stdDeadline}')" class="px-4 py-2 bg-jci-blue hover:bg-jci-navy text-white font-bold rounded-xl shadow-xs text-xs transition cursor-pointer whitespace-nowrap shrink-0"><i class="fa-solid ${isExpired && isAdmin ? 'fa-key text-amber-300' : 'fa-pen-to-square'}"></i> ${isExpired && isAdmin ? 'Admin Submit' : (sub ? 'Edit Evidence' : 'Submit Evidence')}</button>`;

            return `
                <div class="bg-slate-50 border border-slate-200 p-4 rounded-2xl space-y-3 mb-3">
                    <div class="flex items-start justify-between gap-2">
                        <div>
                            <span class="text-[10px] font-extrabold text-jci-blue uppercase bg-blue-50 px-2 py-0.5 rounded-md border border-blue-100">${stdStar}</span>
                            <h4 class="font-extrabold text-slate-900 text-xs mt-1.5">${stdId}. ${stdName}</h4>
                        </div>
                        <div class="shrink-0 text-right">
                            <span class="text-xs font-bold text-slate-700 block">${maxScore} pts</span>
                            <span class="text-[11px] font-extrabold ${isApproved ? 'text-emerald-600' : 'text-slate-400'}">Earned: ${earnedScore} pts</span>
                        </div>
                    </div>
                    ${stdPurpose ? `<p class="text-[11px] text-slate-500 leading-relaxed">${stdPurpose}</p>` : ''}
                    <div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/80 text-[11px]">
                        <div><span class="text-slate-400 font-medium">Deadline:</span> ${deadlineTextHtml}</div>
                        <div>${statusBadge}</div>
                    </div>
                    <div class="pt-1 flex items-center justify-end gap-2">
                        ${actionBtnHtml}
                    </div>
                </div>
            `;
        }).join('');

        // 2. Render khusus Baris Tabel untuk Desktop (xl ke atas)
        const tableRowsHtml = items.map(std => {
            const stdId = String(std.id || std.standard_id || std.code || '');
            const stdName = std.name || std.title || '';
            const stdStar = (std.star || std.star_category || std.category || cat).toUpperCase();
            const maxScore = std.max_score || std.weight || std.points || 10;
            const stdPurpose = std.purpose || std.description || std.requirement || '';
            const stdDeadline = std.deadline ? String(std.deadline).substring(0, 10) : '2026-12-31';

            const sub = chapterSubmissions[stdId] || 
                        chapterSubmissions[std.id] || 
                        Object.values(chapterSubmissions).find(s => String(s.standard_id) === stdId || String(s.id) === stdId);

            const statusUpper = sub ? String(sub.status || '').toUpperCase() : 'NOT_SUBMITTED';
            const isApproved = statusUpper === 'APPROVED';

            const statusInfo = typeof getDeadlineStatus === 'function' ? getDeadlineStatus(stdDeadline) : { isExpired: false, diffDays: 999 };
            const isExpired = statusInfo.isExpired;
            const diffDays = statusInfo.diffDays;

            let deadlineTextHtml = isExpired ? `<span class="text-rose-600 font-bold">${stdDeadline} (Expired)</span>` : `<span class="text-slate-600">${stdDeadline}</span>`;
            let statusBadge = `<span class="px-2.5 py-1 rounded-full text-[10px] font-bold bg-slate-100 text-slate-500 border whitespace-nowrap">Not Submitted</span>`;
            
            if (sub) {
                if (isApproved) {
                    statusBadge = `<span class="px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border whitespace-nowrap">Approved</span>`;
                } else {
                    statusBadge = `<span class="px-2.5 py-1 rounded-full text-[10px] font-bold bg-sky-100 text-sky-800 border whitespace-nowrap">Under Review</span>`;
                }
            }

            const earnedScore = isApproved ? (sub.score_earned || sub.score || maxScore) : 0;
            const safeName = stdName.replace(/'/g, "\\'").replace(/"/g, '&quot;');
            let actionBtnHtml = isApproved 
                ? `<span class="px-3 py-1.5 bg-emerald-100 text-emerald-800 font-bold text-xs rounded-xl">Complete</span>`
                : `<button onclick="openSubmissionModal('${stdId}', '${safeName}', '${stdDeadline}')" class="px-3.5 py-1.5 bg-jci-blue text-white font-bold rounded-xl text-xs">Submit Evidence</button>`;

            return `
                <tr class="hover:bg-slate-50 transition">
                    <td class="py-3 px-3">
                        <div class="font-bold text-slate-900">${stdId}. ${stdName}</div>
                        <div class="text-[11px] text-slate-500 mt-0.5">${stdPurpose}</div>
                    </td>
                    <td class="py-3 px-3 whitespace-nowrap"><span class="text-[10px] font-extrabold text-jci-blue uppercase bg-blue-50 px-2.5 py-1 rounded-md">${stdStar}</span></td>
                    <td class="py-3 px-3 text-[11px] font-medium whitespace-nowrap">${deadlineTextHtml}</td>
                    <td class="py-3 px-3 font-bold text-slate-700 whitespace-nowrap">${maxScore} pts</td>
                    <td class="py-3 px-3 font-extrabold whitespace-nowrap ${isApproved ? 'text-emerald-600' : 'text-slate-400'}">${earnedScore} pts</td>
                    <td class="py-3 px-3 whitespace-nowrap">${statusBadge}</td>
                    <td class="py-3 px-3 text-center whitespace-nowrap">${actionBtnHtml}</td>
                </tr>
            `;
        }).join('');

        return `
            <div class="bg-white rounded-2xl border border-slate-200 shadow-sm space-y-4 p-5 mb-6">
                <div class="flex items-center justify-between border-b pb-3">
                    <h3 class="font-extrabold text-slate-900 text-sm flex items-center gap-2 uppercase">
                        <i class="fa-solid fa-star text-jci-gold"></i> ${cat} STAR STANDARDS
                    </h3>
                    <span class="text-xs bg-blue-50 text-jci-blue font-bold px-3 py-1 rounded-full">${items.length} Standards</span>
                </div>

                <!-- Tampilan Card Khusus Mobile & Tablet (< xl) -->
                <div class="block xl:hidden space-y-3 pb-2">
                    ${cardsHtml}
                </div>

                <!-- Tampilan Tabel Khusus Desktop (xl ke atas) -->
                <div class="hidden xl:block overflow-x-auto">
                    <table class="w-full text-left border-collapse">
                        <thead>
                            <tr class="bg-slate-50 border-b text-[11px] font-bold text-slate-400 uppercase">
                                <th class="py-3 px-3">Standard & Purpose</th>
                                <th class="py-3 px-3">Category</th>
                                <th class="py-3 px-3">Deadline</th>
                                <th class="py-3 px-3">Max Score</th>
                                <th class="py-3 px-3">Earned Score</th>
                                <th class="py-3 px-3">Status</th>
                                <th class="py-3 px-3 text-center">Action</th>
                            </tr>
                        </thead>
                        <tbody class="divide-y divide-slate-100 text-xs">
                            ${tableRowsHtml}
                        </tbody>
                    </table>
                </div>
            </div>
        `;
    }).join('');
}

export function resetSearchStandards() {
    const searchInput = document.getElementById('searchInput');
    if (searchInput) searchInput.value = '';
    renderStandardsList(window.standardsData || [], window.chapterSubmissions || {});
}

/**
 * Buka Modal Submit Bukti
 */
export function openSubmissionModal(stdId, stdName, defaultDeadline) {
    const modal = document.getElementById('submissionModal');
    if (!modal) return;

    const modalStdId = document.getElementById('modalStdId');
    if (modalStdId) modalStdId.value = stdId;

    const modalTitle = document.getElementById('modalStdTitle') || 
                       document.querySelector('#submissionModal h3') || 
                       document.getElementById('mSubTitleHeader');
    if (modalTitle) modalTitle.textContent = `${stdId}. ${stdName}`;

    const existing = (window.chapterSubmissions || {})[stdId];
    let formattedDate = (existing && existing.deadline) ? existing.deadline.substring(0, 10) : (defaultDeadline || '2026-12-31');

    const titleInput = document.getElementById('modalSubTitle') || document.getElementById('mSubTitle');
    const descInput = document.getElementById('modalSubDesc') || document.getElementById('mSubDesc');
    const deadlineInput = document.getElementById('modalSubDeadline') || document.getElementById('mSubDeadline');

    if (existing) {
        if (titleInput) titleInput.value = existing.title || '';
        if (descInput) descInput.value = existing.description || '';
    } else {
        if (titleInput) titleInput.value = '';
        if (descInput) descInput.value = '';
    }

    if (deadlineInput) {
        deadlineInput.value = formattedDate;
        deadlineInput.setAttribute('readonly', 'true');
        deadlineInput.classList.add('bg-slate-100', 'cursor-not-allowed');
    }

    selectedFilesQueue = [];
    submissionUrlsQueue = [];

    if (existing && (existing.url || existing.evidence_url)) {
        const rawUrl = existing.url || existing.evidence_url;
        if (rawUrl.startsWith('[')) {
            try { submissionUrlsQueue = JSON.parse(rawUrl); } catch(e) { submissionUrlsQueue = [rawUrl]; }
        } else if (rawUrl.includes(',')) {
            submissionUrlsQueue = rawUrl.split(',').map(s => s.trim()).filter(Boolean);
        } else {
            submissionUrlsQueue = [rawUrl];
        }
    } else {
        submissionUrlsQueue = [''];
    }

    renderSelectedFilesQueue();
    renderUrlInputsQueue();
    renderExistingUploadedFiles(existing);

    modal.classList.remove('hidden');
}

/**
 * Render Daftar URL Input Dynamic (Add More Link)
 */
export function renderUrlInputsQueue() {
    const container = document.getElementById('submissionUrlsContainer');
    if (!container) return;

    if (submissionUrlsQueue.length === 0) submissionUrlsQueue = [''];

    container.innerHTML = submissionUrlsQueue.map((urlVal, idx) => `
        <div class="flex items-center gap-2 mb-2" id="urlRow_${idx}">
            <div class="relative flex-grow">
                <span class="absolute inset-y-0 left-0 pl-3 flex items-center text-slate-400 text-xs">
                    <i class="fa-solid fa-link"></i>
                </span>
                <input type="text" value="${urlVal || ''}" oninput="updateUrlQueueItem(${idx}, this.value)" placeholder="https://drive.google.com/..." class="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-jci-blue font-medium text-xs">
            </div>
            ${submissionUrlsQueue.length > 1 ? `
                <button type="button" onclick="removeUrlQueueItem(${idx})" class="p-2 text-rose-500 hover:text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-xl transition cursor-pointer shrink-0" title="Hapus URL ini">
                    <i class="fa-solid fa-trash-can"></i>
                </button>
            ` : ''}
        </div>
    `).join('');
}

export function addUrlQueueItem() {
    submissionUrlsQueue.push('');
    renderUrlInputsQueue();
}

export function updateUrlQueueItem(idx, val) {
    submissionUrlsQueue[idx] = val;
}

export function removeUrlQueueItem(idx) {
    submissionUrlsQueue.splice(idx, 1);
    renderUrlInputsQueue();
}

/**
 * Render file lama yang sudah tersimpan di server
 */
function renderExistingUploadedFiles(existingSub) {
    const container = document.getElementById('existingFilesContainer');
    const listEl = document.getElementById('existingFilesList');
    if (!container || !listEl) return;

    if (!existingSub || !existingSub.file) {
        container.classList.add('hidden');
        listEl.innerHTML = '';
        return;
    }

    let filePaths = [];
    const rawFile = String(existingSub.file).trim();
    if (rawFile.startsWith('[')) {
        try { filePaths = JSON.parse(rawFile); } catch (e) { filePaths = [rawFile]; }
    } else if (rawFile.includes(',')) {
        filePaths = rawFile.split(',').map(s => s.trim()).filter(Boolean);
    } else if (rawFile) {
        filePaths = [rawFile];
    }

    if (filePaths.length === 0) {
        container.classList.add('hidden');
        return;
    }

    container.classList.remove('hidden');
    listEl.innerHTML = filePaths.map((path, idx) => {
        const cleanUrl = path.startsWith('/') ? path : `/${path}`;
        const fileName = path.split('/').pop().replace(/^\d+_/, '');
        return `
            <div class="flex items-center justify-between bg-slate-100 px-3 py-1.5 rounded-xl text-[11px] border border-slate-200">
                <a href="${cleanUrl}" target="_blank" class="text-jci-blue hover:underline font-semibold truncate max-w-[320px] inline-flex items-center gap-1.5">
                    <i class="fa-solid fa-file-circle-check text-emerald-600"></i>
                    <span>${idx + 1}. ${fileName}</span>
                </a>
                <span class="text-[10px] text-slate-400 font-medium shrink-0">Tersimpan</span>
            </div>
        `;
    }).join('');
}

export function handleAddFilesToQueue(input) {
    if (!input.files || input.files.length === 0) return;

    for (let i = 0; i < input.files.length; i++) {
        const newFile = input.files[i];
        const isDuplicate = selectedFilesQueue.some(
            f => f.name === newFile.name && f.size === newFile.size
        );
        if (!isDuplicate) {
            selectedFilesQueue.push(newFile);
        }
    }

    input.value = '';
    renderSelectedFilesQueue();
}

export function removeFileFromQueue(index) {
    selectedFilesQueue.splice(index, 1);
    renderSelectedFilesQueue();
}

export function clearSelectedFilesQueue() {
    selectedFilesQueue = [];
    renderSelectedFilesQueue();
}

export function renderSelectedFilesQueue() {
    const container = document.getElementById('selectedFilesQueueContainer');
    const listEl = document.getElementById('selectedFilesQueueList');
    const label = document.getElementById('fileSelectText');

    if (!container || !listEl) return;

    if (selectedFilesQueue.length === 0) {
        container.classList.add('hidden');
        listEl.innerHTML = '';
        if (label) label.textContent = "Klik di sini untuk memilih berkas (Bisa tambah berkali-kali)";
        return;
    }

    container.classList.remove('hidden');
    if (label) {
        label.innerHTML = `<span class="text-jci-blue font-extrabold">${selectedFilesQueue.length} berkas baru siap diunggah</span>`;
    }

    listEl.innerHTML = selectedFilesQueue.map((file, idx) => {
        const sizeKB = (file.size / 1024).toFixed(1);
        const sizeLabel = sizeKB > 1024 ? `${(sizeKB / 1024).toFixed(2)} MB` : `${sizeKB} KB`;

        return `
            <div class="flex items-center justify-between bg-emerald-50/70 border border-emerald-200 px-3 py-2 rounded-xl text-xs">
                <div class="flex items-center gap-2 truncate pr-2">
                    <i class="fa-solid fa-file-arrow-up text-emerald-600 shrink-0"></i>
                    <span class="font-bold text-slate-800 truncate">${idx + 1}. ${file.name}</span>
                    <span class="text-[10px] text-slate-400 shrink-0">(${sizeLabel})</span>
                </div>
                <button type="button" onclick="removeFileFromQueue(${idx})" class="text-rose-500 hover:text-rose-700 hover:bg-rose-100 p-1 rounded-lg transition shrink-0 cursor-pointer" title="Hapus">
                    <i class="fa-solid fa-trash-can"></i>
                </button>
            </div>
        `;
    }).join('');
}

export const updateFileLabel = handleAddFilesToQueue;

export function closeSubmissionModal() {
    const modal = document.getElementById('submissionModal');
    if (modal) modal.classList.add('hidden');
}

/**
 * Handle Submit Form Bukti ke API
 */
export async function handleModalSubmit(e) {
    if (e) e.preventDefault();

    const stdId = document.getElementById('modalStdId')?.value;
    const title = (document.getElementById('modalSubTitle') || document.getElementById('mSubTitle'))?.value;
    const desc = (document.getElementById('modalSubDesc') || document.getElementById('mSubDesc'))?.value;

    const validUrls = submissionUrlsQueue.map(u => u.trim()).filter(Boolean);
    const combinedUrlsStr = validUrls.length > 0 ? JSON.stringify(validUrls) : '';

    const submitBtn = document.querySelector('#modalSubmissionForm button[type="submit"]') || 
                      document.querySelector('#submissionForm button[type="submit"]') || 
                      document.getElementById('modalSubmitBtn');
    if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin mr-1"></i> Submitting...';
    }

    const formData = new FormData();
    formData.append('standard_id', stdId);
    formData.append('chapter_name', state?.currentChapter || localStorage.getItem('currentChapter') || 'Jakarta');
    formData.append('title', title);
    formData.append('description', desc);
    if (combinedUrlsStr) formData.append('evidence_url', combinedUrlsStr);

    if (selectedFilesQueue.length > 0) {
        selectedFilesQueue.forEach(file => {
            formData.append('files', file);
        });
    }

    try {
        const res = await fetchAPI('/submissions', { method: 'POST', body: formData });
        const result = await res.json();
        
        if (!res.ok) throw new Error(result.detail || "Gagal mengirim bukti");

        alert(result.message || "Bukti berhasil dikirim!");
        closeSubmissionModal();
        
        if (window.loadData) await window.loadData();
    } catch (err) {
        alert("Gagal kirim bukti: " + err.message);
    } finally {
        if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.innerHTML = 'Submit Evidence';
        }
    }
}

/**
 * Mencegah browser membuka file saat diseret di atas area
 */
export function handleDragOver(e) {
    if (e) {
        e.preventDefault();
        e.stopPropagation();
    }
    const dropZone = document.getElementById('dropZoneArea');
    if (dropZone) {
        dropZone.classList.add('border-jci-blue', 'bg-blue-50/70', 'scale-[1.01]');
    }
}

/**
 * Mengembalikan style dropzone saat kursor keluar
 */
export function handleDragLeave(e) {
    if (e) {
        e.preventDefault();
        e.stopPropagation();
    }
    const dropZone = document.getElementById('dropZoneArea');
    if (dropZone) {
        dropZone.classList.remove('border-jci-blue', 'bg-blue-50/70', 'scale-[1.01]');
    }
}

/**
 * Handle ketika file dilepaskan (dropped) ke dalam dropzone
 */
export function handleFileDrop(e) {
    if (e) {
        e.preventDefault();
        e.stopPropagation();
    }
    handleDragLeave(e);

    const files = e.dataTransfer ? e.dataTransfer.files : null;
    if (files && files.length > 0) {
        const fakeInput = { files: files };
        handleAddFilesToQueue(fakeInput);
    }
}

// Bind ke window
window.filterCategory = filterCategory;
window.resetSearchStandards = resetSearchStandards;
window.openSubmissionModal = openSubmissionModal;
window.closeSubmissionModal = closeSubmissionModal;
window.handleModalSubmit = handleModalSubmit;
window.updateFileLabel = handleAddFilesToQueue;
window.handleAddFilesToQueue = handleAddFilesToQueue;
window.removeFileFromQueue = removeFileFromQueue;
window.clearSelectedFilesQueue = clearSelectedFilesQueue;
window.addUrlQueueItem = addUrlQueueItem;
window.updateUrlQueueItem = updateUrlQueueItem;
window.removeUrlQueueItem = removeUrlQueueItem;
window.handleDragOver = handleDragOver;
window.handleDragLeave = handleDragLeave;
window.handleFileDrop = handleFileDrop;