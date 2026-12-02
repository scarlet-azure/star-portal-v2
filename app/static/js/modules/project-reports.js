import { fetchAPI } from './api.js';
import { state } from './auth.js';

const DEFAULT_CATEGORY_GROUPS = [
    { key: 'PROGRAM', label: 'Program Awards', badgeClass: 'bg-blue-100 text-jci-blue' },
    { key: 'BOB', label: 'Best of the Best (BoB)', badgeClass: 'bg-amber-100 text-amber-800' },
    { key: 'SENATOR', label: 'Senator Awards', badgeClass: 'bg-purple-100 text-purple-800' }
];

let activeProjectSchema = null;
let chapterReportsCache = [];
let uploadedProjectPhotos = [];
let currentEditingAnswers = {};
let prCategoryGroupFilter = 'ALL';

function parseAnswersSafe(raw) {
    if (!raw) return {};
    if (typeof raw === 'object') return raw;
    try { return JSON.parse(raw); } catch (e) { return {}; }
}

function getDynamicCategoryGroups() {
    const metaField = (activeProjectSchema?.fields || []).find(f => f && f.key === '_category_groups_meta');
    const groups = (metaField && Array.isArray(metaField.groups) && metaField.groups.length > 0)
        ? [...metaField.groups]
        : [...DEFAULT_CATEGORY_GROUPS];

    (activeProjectSchema?.award_categories || []).forEach(c => {
        const gKey = detectCategoryGroup(c);
        if (!groups.some(g => g.key === gKey)) {
            groups.push({ key: gKey, label: gKey, badgeClass: 'bg-emerald-100 text-emerald-800' });
        }
    });

    return groups;
}

function detectCategoryGroup(catObj) {
    if (catObj && typeof catObj === 'object' && catObj.group) {
        return String(catObj.group).toUpperCase();
    }
    const code = String(catObj?.code || '').toUpperCase();
    const name = String(catObj?.name || catObj || '').toUpperCase();
    if (code.startsWith('BOB') || name.startsWith('BOB')) return 'BOB';
    if (code.startsWith('SEN') || name.startsWith('SENATOR')) return 'SENATOR';
    return 'PROGRAM';
}

export function togglePrExportMenu(menuId, event) {
    if (event) event.stopPropagation();
    document.querySelectorAll('.pr-export-dropdown').forEach(el => {
        if (el.id !== menuId) el.classList.add('hidden');
    });
    const target = document.getElementById(menuId);
    if (target) target.classList.toggle('hidden');
}

document.addEventListener('click', () => {
    document.querySelectorAll('.pr-export-dropdown').forEach(el => el.classList.add('hidden'));
});

export async function loadProjectReportsTab() {
    try {
        const chapterName = state?.currentChapter || localStorage.getItem('jci_chapter') || 'Jakarta';
        const [schemaRes, listRes] = await Promise.all([
            fetchAPI('/project-reports/schema'),
            fetchAPI(`/project-reports/chapter/${encodeURIComponent(chapterName)}`)
        ]);

        if (schemaRes && schemaRes.ok) {
            activeProjectSchema = await schemaRes.json();
            const titleEl = document.getElementById('prFormHeaderTitle');
            const descEl = document.getElementById('prFormHeaderDesc');
            const badgeEl = document.getElementById('prDeadlineBadge');
            const newBtn = document.getElementById('btnOpenNewProjectModal');

            if (titleEl && activeProjectSchema.title) titleEl.textContent = activeProjectSchema.title;
            if (descEl && activeProjectSchema.description) descEl.textContent = activeProjectSchema.description;
            if (badgeEl) {
                badgeEl.innerHTML = activeProjectSchema.is_expired
                    ? `<i class="fa-solid fa-lock text-rose-300 mr-1"></i> Closed (${activeProjectSchema.deadline})`
                    : `<i class="fa-regular fa-clock text-jci-gold mr-1"></i> Deadline: ${activeProjectSchema.deadline}`;
            }

            const isAdmin = (state?.currentRole === 'ADMIN' || state?.currentRole === 'UserRole.ADMIN');
            if (newBtn && activeProjectSchema.is_expired && !isAdmin) {
                newBtn.disabled = true;
                newBtn.classList.add('opacity-50', 'cursor-not-allowed');
            }
        }

        if (listRes && listRes.ok) {
            chapterReportsCache = await listRes.json();
        }
        renderChapterProjectReportsList();
    } catch (err) {
        console.error('Gagal memuat Project Reports:', err);
    }
}

function renderChapterProjectReportsList() {
    const container = document.getElementById('chapterProjectReportsList');
    if (!container) return;

    if (!chapterReportsCache.length) {
        container.innerHTML = `
            <div class="col-span-full p-10 text-center bg-white rounded-2xl border border-slate-200 space-y-2">
                <div class="w-12 h-12 rounded-2xl bg-blue-50 text-jci-blue flex items-center justify-center mx-auto">
                    <i class="fa-solid fa-folder-plus text-lg"></i>
                </div>
                <h4 class="font-extrabold text-sm text-slate-800">Belum Ada Project Report</h4>
                <p class="text-xs text-slate-500">Klik tombol <strong>Buat Project Report Baru</strong> di atas untuk mendokumentasikan proyek atau mendaftar JCI Awards.</p>
            </div>
        `;
        return;
    }

    const isExpired = Boolean(activeProjectSchema?.is_expired);
    const isAdmin = (state?.currentRole === 'ADMIN' || state?.currentRole === 'UserRole.ADMIN');

    container.innerHTML = chapterReportsCache.map(rep => {
        const answers = parseAnswersSafe(rep.answers_json);
        const canEdit = !isExpired || isAdmin;
        const catDisplay = rep.award_category || answers._selected_category || 'General Project Report';
        const editBtnLabel = isExpired && isAdmin ? 'Admin Edit' : 'Edit Report';

        return `
            <div class="bg-white border border-slate-200 rounded-2xl p-5 shadow-2xs flex flex-col justify-between space-y-4">
                <div class="space-y-2">
                    <div class="flex items-start justify-between gap-2">
                        <span class="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-sky-100 text-sky-800">${rep.status}</span>
                        <span class="text-xs font-extrabold text-emerald-700">${rep.evaluator_score || 0} pts</span>
                    </div>
                    <h4 class="font-extrabold text-sm text-slate-900">${rep.project_title}</h4>
                    <div class="text-[11px] font-bold text-jci-blue">${catDisplay}</div>

                    ${rep.apply_national_convention ? `
                        <div class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-amber-50 border border-amber-200 text-[11px] font-bold text-amber-900">
                            <i class="fa-solid fa-trophy text-amber-500"></i> Terdaftar Nominasi National Convention Award
                        </div>
                    ` : `
                        <div class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-slate-100 border border-slate-200 text-[11px] font-semibold text-slate-600">
                            <i class="fa-regular fa-file-lines text-slate-400"></i> Tersimpan sebagai Project Report Biasa
                        </div>
                    `}

                    ${rep.evaluator_notes ? `
                        <div class="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-700">
                            <strong>Catatan Assessor:</strong> ${rep.evaluator_notes}
                        </div>
                    ` : ''}
                </div>

                <!-- FOOTER AKSI KARTU: HAPUS & EXPORT DI KIRI, AJUKAN AWARD & EDIT DI KANAN -->
                <div class="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                    <div class="flex items-center gap-1.5">
                        ${canEdit ? `
                            <button type="button" onclick="deleteChapterProjectReport(${rep.id})"
                                class="px-2.5 py-1.5 text-rose-500 hover:bg-rose-50 font-bold rounded-xl text-xs cursor-pointer inline-flex items-center gap-1" title="Hapus Laporan">
                                <i class="fa-solid fa-trash-can"></i> Hapus
                            </button>
                        ` : ''}

                        <div class="relative">
                            <button type="button" onclick="togglePrExportMenu('prExportMenu_${rep.id}', event)"
                                class="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs cursor-pointer inline-flex items-center gap-1.5">
                                <i class="fa-solid fa-file-export text-slate-500"></i> Export <i class="fa-solid fa-chevron-down text-[9px]"></i>
                            </button>
                            <div id="prExportMenu_${rep.id}"
                                class="pr-export-dropdown hidden absolute left-0 bottom-full mb-1.5 w-52 bg-white border border-slate-200 rounded-2xl shadow-xl py-1.5 z-30">
                                <a href="/project-reports/${rep.id}/export/pdf" target="_blank"
                                    class="flex items-center gap-2.5 px-3.5 py-2 hover:bg-rose-50 text-slate-700 hover:text-rose-700 font-bold text-xs transition">
                                    <i class="fa-solid fa-file-pdf text-rose-600 w-4 text-center"></i>
                                    <div>
                                        <div>Export PDF Dossier</div>
                                        <div class="text-[10px] font-normal text-slate-400">Dokumen lengkap A4</div>
                                    </div>
                                </a>
                                <a href="/project-reports/${rep.id}/export/pptx" target="_blank"
                                    class="flex items-center gap-2.5 px-3.5 py-2 hover:bg-orange-50 text-slate-700 hover:text-orange-700 font-bold text-xs transition">
                                    <i class="fa-solid fa-file-powerpoint text-orange-600 w-4 text-center"></i>
                                    <div>
                                        <div>Export PowerPoint (.pptx)</div>
                                        <div class="text-[10px] font-normal text-slate-400">Slide presentasi 16:9</div>
                                    </div>
                                </a>
                            </div>
                        </div>
                    </div>

                    <div class="flex flex-wrap items-center gap-2">
                        ${canEdit ? `
                            ${!rep.apply_national_convention ? `
                                <button type="button" onclick="promoteReportToAward(${rep.id}, true)"
                                    class="px-3.5 py-1.5 bg-amber-500 hover:bg-amber-600 text-white font-extrabold rounded-xl text-xs cursor-pointer inline-flex items-center gap-1.5 shadow-2xs">
                                    <i class="fa-solid fa-trophy"></i> Ajukan Award
                                </button>
                            ` : `
                                <button type="button" onclick="promoteReportToAward(${rep.id}, false)"
                                    class="px-3 py-1.5 bg-slate-100 hover:bg-rose-50 text-slate-600 hover:text-rose-600 font-bold rounded-xl text-xs cursor-pointer inline-flex items-center gap-1">
                                    <i class="fa-solid fa-ban"></i> Batalkan Award
                                </button>
                            `}
                            <button type="button" onclick="openProjectReportFormModal(${rep.id})"
                                class="px-3.5 py-1.5 bg-jci-blue hover:bg-jci-navy text-white font-bold rounded-xl text-xs cursor-pointer inline-flex items-center gap-1.5">
                                <i class="fa-solid ${isExpired && isAdmin ? 'fa-key text-amber-300' : 'fa-pen-to-square'}"></i> ${editBtnLabel}
                            </button>
                        ` : `
                            <span class="px-3 py-1.5 bg-slate-100 text-slate-400 font-bold rounded-xl text-xs">
                                <i class="fa-solid fa-lock mr-1"></i> Locked
                            </span>
                        `}
                    </div>
                </div>
            </div>
        `;
    }).join('');
}

// ==========================================
// CATEGORY CARD PICKER & DYNAMIC FILTER PILLS
// ==========================================
function renderPrCategoryGroupPills() {
    const pillsContainer = document.getElementById('prCategoryGroupPills');
    if (!pillsContainer) return;

    const groups = getDynamicCategoryGroups();
    const cats = activeProjectSchema?.award_categories || [];

    pillsContainer.innerHTML = [
        `<button type="button" onclick="setPrCategoryGroupFilter('ALL')" data-pr-grp="ALL"
            class="pr-grp-pill px-3 py-1.5 rounded-xl font-bold text-[11px] cursor-pointer ${
                prCategoryGroupFilter === 'ALL' ? 'bg-jci-blue text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }">
            Semua Kategori (${cats.length})
        </button>`,
        ...groups.map(g => {
            const count = cats.filter(c => detectCategoryGroup(c) === g.key).length;
            const isAct = prCategoryGroupFilter === g.key;
            return `
                <button type="button" onclick="setPrCategoryGroupFilter('${g.key}')" data-pr-grp="${g.key}"
                    class="pr-grp-pill px-3 py-1.5 rounded-xl font-bold text-[11px] cursor-pointer ${
                        isAct ? 'bg-jci-blue text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }">
                    ${g.label} (${count})
                </button>
            `;
        })
    ].join('');
}

export function setPrCategoryGroupFilter(grp) {
    prCategoryGroupFilter = grp;
    renderPrCategoryGroupPills();
    renderCategoryPickerCards();
}

export function renderCategoryPickerCards() {
    const grid = document.getElementById('prCategoryCardsGrid');
    if (!grid) return;

    const query = (document.getElementById('prCategorySearchInput')?.value || '').toLowerCase().trim();
    const cats = activeProjectSchema?.award_categories || [];
    const groups = getDynamicCategoryGroups();

    const filtered = cats.filter(c => {
        const name = (typeof c === 'string' ? c : c.name) || '';
        const obj = (typeof c === 'object' ? c.objective : '') || '';
        const grp = detectCategoryGroup(c);
        const matchGrp = prCategoryGroupFilter === 'ALL' || grp === prCategoryGroupFilter;
        const matchQ = !query || name.toLowerCase().includes(query) || obj.toLowerCase().includes(query);
        return matchGrp && matchQ;
    });

    if (!filtered.length) {
        grid.innerHTML = `<div class="col-span-full p-6 text-center text-xs text-slate-400 bg-slate-50 rounded-xl border border-slate-200">Tidak ada kategori yang cocok dengan pencarian.</div>`;
        return;
    }

    grid.innerHTML = filtered.map(c => {
        const name = typeof c === 'string' ? c : c.name;
        const obj = (typeof c === 'object' ? c.objective : '') || 'Formulir pelaporan & evaluasi JCI Awards.';
        const grp = detectCategoryGroup(c);
        const groupMeta = groups.find(g => g.key === grp);

        const badgeStyle = groupMeta?.badgeClass || (
            grp === 'BOB'
                ? 'bg-amber-100 text-amber-800'
                : grp === 'SENATOR'
                    ? 'bg-purple-100 text-purple-800'
                    : 'bg-blue-100 text-jci-blue'
        );
        const badgeText = groupMeta?.label || grp;
        const safeName = name.replace(/'/g, "\\'").replace(/"/g, '"');

        return `
            <button type="button" onclick="onSelectReportCategory('${safeName}')"
                class="text-left p-3.5 rounded-2xl bg-white hover:bg-blue-50/60 border border-slate-200 hover:border-jci-blue transition cursor-pointer flex flex-col justify-between gap-2 group shadow-2xs">
                <div class="space-y-1">
                    <span class="inline-block px-2 py-0.5 rounded-md text-[10px] font-extrabold ${badgeStyle}">${badgeText}</span>
                    <div class="font-extrabold text-xs text-slate-900 group-hover:text-jci-blue leading-snug">${name}</div>
                    <p class="text-[11px] text-slate-500 line-clamp-2 leading-relaxed">${obj}</p>
                </div>
                <span class="text-[11px] font-bold text-jci-blue inline-flex items-center gap-1">
                    Pilih Kategori Ini <i class="fa-solid fa-arrow-right text-[10px]"></i>
                </span>
            </button>
        `;
    }).join('');
}

export function resetPrCategorySelection() {
    const hiddenInput = document.getElementById('prAwardCategorySelect');
    if (hiddenInput) hiddenInput.value = '';
    document.getElementById('prCategoryPickerSection')?.classList.remove('hidden');
    document.getElementById('prSelectedCategoryBanner')?.classList.add('hidden');
    document.getElementById('prFormBodyWrapper')?.classList.add('hidden');
    renderPrCategoryGroupPills();
    renderCategoryPickerCards();
}

// ==========================================
// CHAR COUNTER & PHOTO UPLOAD
// ==========================================
export function updateCharCounter(inputEl, counterId, maxLen) {
    const counter = document.getElementById(counterId);
    if (counter && inputEl) counter.textContent = `${inputEl.value.length}/${maxLen}`;
}

export async function handleProjectPhotosUpload(inputEl) {
    if (!inputEl.files || inputEl.files.length === 0) return;

    if (uploadedProjectPhotos.length + inputEl.files.length > 3) {
        alert("Maksimal 3 foto (Best Photo: 2-3 foto, maks. 1 MB per file).");
        inputEl.value = '';
        return;
    }

    const formData = new FormData();
    for (let i = 0; i < inputEl.files.length; i++) {
        const file = inputEl.files[i];
        if (file.size > 1 * 1024 * 1024) {
            alert(`File "${file.name}" melebihi batas 1 MB!`);
            inputEl.value = '';
            return;
        }
        formData.append('files', file);
    }

    try {
        const res = await fetchAPI('/project-reports/upload-photos', { method: 'POST', body: formData });
        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || 'Gagal mengunggah foto');

        (data.urls || []).forEach(u => uploadedProjectPhotos.push(u));
        renderUploadedPhotosPreview();
    } catch (err) {
        alert('Error upload foto: ' + err.message);
    } finally {
        inputEl.value = '';
    }
}

export function removeUploadedProjectPhoto(idx) {
    uploadedProjectPhotos.splice(idx, 1);
    renderUploadedPhotosPreview();
}

function renderUploadedPhotosPreview() {
    const listEl = document.getElementById('prPhotosPreviewList');
    if (!listEl) return;

    listEl.innerHTML = uploadedProjectPhotos.map((url, idx) => `
        <div class="relative group border border-slate-200 rounded-xl overflow-hidden bg-slate-100 h-24">
            <img src="${url}" alt="Best Photo ${idx + 1}" class="w-full h-full object-cover">
            <button type="button" onclick="removeUploadedProjectPhoto(${idx})"
                class="absolute top-1 right-1 w-6 h-6 rounded-full bg-rose-600 text-white text-[10px] flex items-center justify-center shadow cursor-pointer">
                <i class="fa-solid fa-trash-can"></i>
            </button>
        </div>
    `).join('');
}

// ==========================================
// MODAL FORM OPEN, DYNAMIC RENDER & SUBMIT
// ==========================================
export async function openProjectReportFormModal(editId = null) {
    if (!activeProjectSchema) {
        await loadProjectReportsTab();
    }

    const modal = document.getElementById('projectReportModal');
    const submitBtn = document.getElementById('prSubmitBtn');
    if (!modal) return;

    const existing = editId ? chapterReportsCache.find(r => r.id === editId) : null;
    const answers = existing ? parseAnswersSafe(existing.answers_json) : {};
    currentEditingAnswers = { ...answers };
    const selectedCat = existing ? (existing.award_category || answers._selected_category || '') : '';

    document.getElementById('prEditReportId').value = existing ? existing.id : '';
    document.getElementById('prModalTitle').textContent = existing ? `Edit Project Report: ${existing.project_title}` : 'Buat Project Report Baru';
    document.getElementById('prProjectTitle').value = existing ? existing.project_title : '';

    const searchInput = document.getElementById('prCategorySearchInput');
    if (searchInput) searchInput.value = '';
    prCategoryGroupFilter = 'ALL';
    renderPrCategoryGroupPills();

    if (submitBtn) {
        submitBtn.innerHTML = existing
            ? '<i class="fa-solid fa-floppy-disk"></i> Simpan Perubahan Report'
            : '<i class="fa-solid fa-paper-plane"></i> Simpan & Kirim Report';
    }

    uploadedProjectPhotos = Array.isArray(answers.best_photos) ? [...answers.best_photos] : [];

    const applyCb = document.getElementById('prApplyAwardCheckbox');
    const applyChecked = existing ? Boolean(existing.apply_national_convention) : false;
    if (applyCb) applyCb.checked = applyChecked;
    toggleNationalAwardFields(applyChecked);
    document.getElementById('prAwardPitch').value = existing?.award_pitch || '';

    if (selectedCat) {
        onSelectReportCategory(selectedCat, currentEditingAnswers);
    } else {
        resetPrCategorySelection();
    }

    modal.classList.remove('hidden');
}

export function onSelectReportCategory(selectedCategoryName, savedAnswers = null) {
    const hiddenInput = document.getElementById('prAwardCategorySelect');
    const bodyWrapper = document.getElementById('prFormBodyWrapper');
    const fieldsContainer = document.getElementById('prDynamicFieldsContainer');
    if (!bodyWrapper || !fieldsContainer) return;

    if (hiddenInput) hiddenInput.value = selectedCategoryName || '';

    if (!selectedCategoryName) {
        resetPrCategorySelection();
        return;
    }

    document.getElementById('prCategoryPickerSection')?.classList.add('hidden');
    document.getElementById('prSelectedCategoryBanner')?.classList.remove('hidden');
    const nameDisp = document.getElementById('prSelectedCategoryNameDisplay');
    if (nameDisp) nameDisp.textContent = selectedCategoryName;

    const activeAnswers = savedAnswers || { ...currentEditingAnswers };
    document.querySelectorAll('.pr-dynamic-input').forEach(el => {
        const k = el.getAttribute('data-pr-key');
        if (k && el.value) activeAnswers[k] = el.value;
    });
    currentEditingAnswers = activeAnswers;

    bodyWrapper.classList.remove('hidden');

    const rawChapter = (state?.currentChapter || localStorage.getItem('jci_chapter') || 'Jakarta').trim();
    const formattedChapter = rawChapter.toUpperCase().startsWith('JCI ') ? rawChapter : `JCI ${rawChapter}`;

    const schemaFields = (activeProjectSchema?.fields || []).filter(f => f && f.key !== '_category_groups_meta');
    fieldsContainer.innerHTML = `
        <div class="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3.5">
            <div class="text-[11px] font-extrabold uppercase tracking-wider text-jci-blue border-b border-slate-200 pb-1.5">
                I. Opening & Project Overview
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                ${schemaFields.map(f => {
                    let defaultAuto = f.default_value ?? '';
                    if (f.key === 'local_organization' || f.key === 'national_organization') {
                        defaultAuto = formattedChapter;
                    }
                    const val = activeAnswers[f.key] ?? defaultAuto;
                    const reqAttr = f.required ? 'required' : '';
                    const reqStar = f.required ? '<span class="text-rose-500">*</span>' : '';
                    const maxAttr = f.max_length ? `maxlength="${f.max_length}" oninput="updateCharCounter(this, 'cnt_${f.key}', ${f.max_length})"` : '';
                    const counterBadge = f.max_length ? `<span id="cnt_${f.key}" class="text-[10px] font-bold text-slate-400 float-right">${String(val).length}/${f.max_length}</span>` : '';
                    const colSpan = (f.type === 'textarea' || f.type === 'file_multi' || f.type === 'url') ? 'sm:col-span-2' : '';

                    if (f.type === 'file_multi') {
                        return `
                            <div class="${colSpan}">
                                <label class="block font-bold text-slate-700 mb-1">${f.label} ${reqStar}</label>
                                <div class="p-3 bg-white border border-dashed border-slate-300 rounded-xl space-y-2">
                                    <input type="file" accept="image/*" multiple onchange="handleProjectPhotosUpload(this)"
                                        class="text-xs text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-jci-blue file:text-white cursor-pointer">
                                    <p class="text-[10px] text-slate-400">2–3 foto terbaik, ukuran masing-masing maksimal 1 MB.</p>
                                    <div id="prPhotosPreviewList" class="grid grid-cols-3 gap-2 pt-1"></div>
                                </div>
                            </div>
                        `;
                    }

                    if (f.type === 'textarea') {
                        return `
                            <div class="${colSpan}">
                                <label class="block font-bold text-slate-700 mb-1">${f.label} ${reqStar} ${counterBadge}</label>
                                <textarea data-pr-key="${f.key}" ${reqAttr} ${maxAttr} rows="2" placeholder="${f.placeholder || ''}"
                                    class="pr-dynamic-input w-full p-2.5 bg-white border border-slate-200 rounded-xl font-medium text-slate-800">${val}</textarea>
                            </div>
                        `;
                    }

                    const inputType = ['number', 'date', 'url', 'email'].includes(f.type) ? f.type : 'text';
                    return `
                        <div class="${colSpan}">
                            <label class="block font-bold text-slate-700 mb-1">${f.label} ${reqStar} ${counterBadge}</label>
                            <input type="${inputType}" data-pr-key="${f.key}" ${reqAttr} ${maxAttr} value="${val}" placeholder="${f.placeholder || ''}"
                                class="pr-dynamic-input w-full p-2.5 bg-white border border-slate-200 rounded-xl font-medium text-slate-800">
                        </div>
                    `;
                }).join('')}
            </div>
        </div>
    `;

    renderUploadedPhotosPreview();
    renderAwardCategoryQuestions(selectedCategoryName, activeAnswers);
}

export function renderAwardCategoryQuestions(selectedCategoryName, savedAnswers = {}) {
    const qContainer = document.getElementById('prAwardQuestionsContainer');
    if (!qContainer) return;

    const cats = activeProjectSchema?.award_categories || [];
    const catObj = cats.find(c => (typeof c === 'object' && c.name === selectedCategoryName));

    if (!catObj || !Array.isArray(catObj.sections)) {
        qContainer.innerHTML = '';
        return;
    }

    let extraFieldHtml = '';
    if (catObj.extra_opening_field && catObj.extra_opening_field.key) {
        const ef = catObj.extra_opening_field;
        const efVal = savedAnswers[ef.key] || '';
        const efControl = ef.type === 'textarea'
            ? `<textarea data-pr-key="${ef.key}" required rows="3" placeholder="${ef.placeholder || ''}"
                class="pr-dynamic-input w-full p-2.5 bg-white border border-amber-300 rounded-xl font-medium text-slate-800 focus:ring-2 focus:ring-amber-500 focus:outline-none">${efVal}</textarea>`
            : `<input type="text" data-pr-key="${ef.key}" required value="${efVal}" placeholder="${ef.placeholder || ''}"
                class="pr-dynamic-input w-full p-2.5 bg-white border border-amber-300 rounded-xl font-bold text-slate-800 focus:ring-2 focus:ring-amber-500 focus:outline-none">`;

        extraFieldHtml = `
            <div class="p-4 rounded-2xl bg-amber-50 border border-amber-300 space-y-1.5">
                <label class="block font-extrabold text-xs text-amber-950">${ef.label} <span class="text-rose-500">*</span></label>
                ${efControl}
            </div>
        `;
    }

    qContainer.innerHTML = `
        <div class="p-4 rounded-2xl bg-blue-50/80 border border-blue-200 space-y-1">
            <span class="text-[10px] font-extrabold uppercase tracking-wider text-jci-blue">Objective (${catObj.name})</span>
            <p class="text-xs text-slate-700 leading-relaxed">${catObj.objective}</p>
        </div>

        ${extraFieldHtml}

        ${catObj.sections.map((sec, sIdx) => `
            <div class="p-4 rounded-2xl bg-white border border-slate-200 shadow-2xs space-y-3.5">
                <div class="flex items-center justify-between border-b border-slate-100 pb-2">
                    <h4 class="font-extrabold text-xs sm:text-sm text-slate-900">II.${sIdx + 1}. ${sec.title}</h4>
                    <span class="px-2.5 py-0.5 rounded-lg bg-emerald-100 text-emerald-800 font-extrabold text-[11px]">Bobot: ${sec.weight}%</span>
                </div>
                <div class="space-y-4">
                    ${sec.questions.map((q, qIdx) => {
                        const ansVal = savedAnswers[q.key] || '';
                        return `
                            <div class="space-y-1.5 bg-slate-50/70 p-3 rounded-xl border border-slate-200/80">
                                <label class="block font-extrabold text-xs text-slate-800">${qIdx + 1}) ${q.question} <span class="text-rose-500">*</span></label>
                                <p class="text-[11px] text-slate-500 italic"><strong class="text-jci-blue not-italic">Expected Content:</strong> ${q.expected}</p>
                                <textarea data-pr-key="${q.key}" required rows="3" placeholder="Tuliskan jawaban lengkap Anda di sini..."
                                    class="pr-dynamic-input w-full p-2.5 bg-white border border-slate-200 rounded-xl font-medium text-slate-800 focus:ring-2 focus:ring-jci-blue focus:outline-none">${ansVal}</textarea>
                            </div>
                        `;
                    }).join('')}
                </div>
            </div>
        `).join('')}
    `;
}

export function closeProjectReportModal() {
    document.getElementById('projectReportModal')?.classList.add('hidden');
}

export function toggleNationalAwardFields(isChecked) {
    const wrapper = document.getElementById('prAwardDetailsWrapper');
    if (wrapper) wrapper.classList.toggle('hidden', !isChecked);
}

export async function handleProjectReportSubmit(e) {
    if (e) e.preventDefault();

    const editId = document.getElementById('prEditReportId')?.value;
    const projectTitle = document.getElementById('prProjectTitle')?.value.trim();
    const selectedCategory = document.getElementById('prAwardCategorySelect')?.value || '';
    const applyAward = Boolean(document.getElementById('prApplyAwardCheckbox')?.checked);
    const awardPitch = document.getElementById('prAwardPitch')?.value.trim() || '';

    if (!selectedCategory) {
        alert('Silakan pilih Kategori Report terlebih dahulu.');
        return;
    }

    const answers = {
        ...currentEditingAnswers,
        _selected_category: selectedCategory,
        best_photos: uploadedProjectPhotos
    };
    document.querySelectorAll('.pr-dynamic-input').forEach(el => {
        const k = el.getAttribute('data-pr-key');
        if (k) answers[k] = el.value;
    });

    const isAdmin = (state?.currentRole === 'ADMIN' || state?.currentRole === 'UserRole.ADMIN');
    const payload = {
        chapter_name: state?.currentChapter || localStorage.getItem('jci_chapter') || 'Jakarta',
        project_title: projectTitle,
        answers,
        apply_national_convention: applyAward,
        award_category: selectedCategory,
        award_pitch: applyAward ? awardPitch : null,
        is_admin_override: isAdmin
    };

    const url = editId ? `/project-reports/${editId}` : '/project-reports/submit';
    const method = editId ? 'PUT' : 'POST';

    try {
        const res = await fetchAPI(url, {
            method,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || 'Gagal menyimpan Project Report');

        alert(data.message || 'Project Report berhasil disimpan!');
        closeProjectReportModal();
        await loadProjectReportsTab();
    } catch (err) {
        alert('Gagal menyimpan: ' + err.message);
    }
}

// ==========================================
// CUSTOM MODAL: AJUKAN / BATALKAN AWARD
// ==========================================
export function promoteReportToAward(reportId, shouldApply = true) {
    const rep = chapterReportsCache.find(r => r.id === reportId);
    if (!rep) return;

    const answers = parseAnswersSafe(rep.answers_json);
    const category = rep.award_category || answers._selected_category || '';
    if (shouldApply && !category) {
        alert("Silakan klik 'Edit Report' terlebih dahulu untuk memilih kategori Award.");
        openProjectReportFormModal(reportId);
        return;
    }

    const modalEl = document.getElementById('promoteAwardModal');
    if (!modalEl) return;

    document.getElementById('paReportId').value = rep.id;
    document.getElementById('paShouldApply').value = shouldApply ? 'true' : 'false';
    document.getElementById('paProjectTitleDisplay').textContent = rep.project_title;
    document.getElementById('paCategoryBadgeDisplay').innerHTML = `<i class="fa-solid fa-award"></i> ${category}`;
    document.getElementById('paAwardPitchInput').value = rep.award_pitch || '';

    const titleEl = document.getElementById('paModalHeaderTitle');
    const subEl = document.getElementById('paModalHeaderSub');
    const pitchWrap = document.getElementById('paPitchInputWrapper');
    const warnBox = document.getElementById('paCancelWarningBox');
    const confirmBtn = document.getElementById('paConfirmBtn');

    if (shouldApply) {
        titleEl.textContent = 'Ajukan National Convention Award';
        subEl.textContent = 'Daftarkan laporan ini ke nominasi juri National Convention';
        pitchWrap?.classList.remove('hidden');
        warnBox?.classList.add('hidden');
        confirmBtn.className = 'px-5 py-2.5 bg-amber-500 hover:bg-amber-600 text-white font-extrabold rounded-xl shadow-xs cursor-pointer flex items-center gap-1.5';
        confirmBtn.innerHTML = '<i class="fa-solid fa-trophy"></i> Konfirmasi Ajukan Award';
    } else {
        titleEl.textContent = 'Batalkan Pengajuan Award';
        subEl.textContent = 'Kembalikan status menjadi Regular Project Report';
        pitchWrap?.classList.add('hidden');
        warnBox?.classList.remove('hidden');
        confirmBtn.className = 'px-5 py-2.5 bg-rose-600 hover:bg-rose-700 text-white font-extrabold rounded-xl shadow-xs cursor-pointer flex items-center gap-1.5';
        confirmBtn.innerHTML = '<i class="fa-solid fa-ban"></i> Ya, Batalkan Award';
    }

    modalEl.classList.remove('hidden');
}

export function closePromoteAwardModal() {
    document.getElementById('promoteAwardModal')?.classList.add('hidden');
}

export async function submitPromoteAwardModal(e) {
    if (e) e.preventDefault();
    const reportId = parseInt(document.getElementById('paReportId')?.value || '0', 10);
    const shouldApply = document.getElementById('paShouldApply')?.value === 'true';
    const pitch = document.getElementById('paAwardPitchInput')?.value.trim() || '';

    const rep = chapterReportsCache.find(r => r.id === reportId);
    if (!rep) return;

    const answers = parseAnswersSafe(rep.answers_json);
    const category = rep.award_category || answers._selected_category || '';
    const isAdmin = (state?.currentRole === 'ADMIN' || state?.currentRole === 'UserRole.ADMIN');

    try {
        const res = await fetchAPI(`/project-reports/${reportId}/apply-award`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                apply_national_convention: shouldApply,
                award_category: category,
                award_pitch: pitch,
                is_admin_override: isAdmin
            })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || 'Gagal memperbarui status Award');

        closePromoteAwardModal();
        await loadProjectReportsTab();
    } catch (err) {
        alert('Error: ' + err.message);
    }
}

// ==========================================
// CUSTOM MODAL: HAPUS PROJECT REPORT
// ==========================================
export function deleteChapterProjectReport(reportId) {
    const rep = chapterReportsCache.find(r => r.id === reportId);
    if (!rep) return;

    document.getElementById('delReportId').value = rep.id;
    document.getElementById('delReportTitleDisplay').textContent = rep.project_title;
    document.getElementById('deleteReportModal')?.classList.remove('hidden');
}

export function closeDeleteReportModal() {
    document.getElementById('deleteReportModal')?.classList.add('hidden');
}

export async function confirmDeleteProjectReport() {
    const reportId = parseInt(document.getElementById('delReportId')?.value || '0', 10);
    if (!reportId) return;

    const btn = document.getElementById('btnConfirmDeleteReport');
    if (btn) {
        btn.disabled = true;
        btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Menghapus...';
    }

    try {
        const res = await fetchAPI(`/project-reports/${reportId}`, { method: 'DELETE' });
        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || 'Gagal menghapus laporan');

        closeDeleteReportModal();
        await loadProjectReportsTab();
    } catch (err) {
        alert('Error: ' + err.message);
    } finally {
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = '<i class="fa-solid fa-trash-can"></i> Ya, Hapus Permanen';
        }
    }
}

window.loadProjectReportsTab = loadProjectReportsTab;
window.togglePrExportMenu = togglePrExportMenu;
window.setPrCategoryGroupFilter = setPrCategoryGroupFilter;
window.renderCategoryPickerCards = renderCategoryPickerCards;
window.resetPrCategorySelection = resetPrCategorySelection;
window.updateCharCounter = updateCharCounter;
window.handleProjectPhotosUpload = handleProjectPhotosUpload;
window.removeUploadedProjectPhoto = removeUploadedProjectPhoto;
window.openProjectReportFormModal = openProjectReportFormModal;
window.onSelectReportCategory = onSelectReportCategory;
window.renderAwardCategoryQuestions = renderAwardCategoryQuestions;
window.closeProjectReportModal = closeProjectReportModal;
window.toggleNationalAwardFields = toggleNationalAwardFields;
window.handleProjectReportSubmit = handleProjectReportSubmit;
window.promoteReportToAward = promoteReportToAward;
window.closePromoteAwardModal = closePromoteAwardModal;
window.submitPromoteAwardModal = submitPromoteAwardModal;
window.deleteChapterProjectReport = deleteChapterProjectReport;
window.closeDeleteReportModal = closeDeleteReportModal;
window.confirmDeleteProjectReport = confirmDeleteProjectReport;