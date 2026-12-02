import { fetchAPI } from '../api.js';

const DEFAULT_GROUPS = [
    { key: 'PROGRAM', label: 'Program Awards', badgeClass: 'bg-blue-100 text-jci-blue' },
    { key: 'BOB', label: 'Best of the Best (BoB)', badgeClass: 'bg-amber-100 text-amber-800' },
    { key: 'SENATOR', label: 'Senator Awards', badgeClass: 'bg-purple-100 text-purple-800' }
];

let builderSchema = {
    title: 'JCI Indonesia Project Report, BoB & Senator Awards Portal',
    description: '',
    deadline: '2026-12-15',
    category_groups: [...DEFAULT_GROUPS],
    award_categories: [],
    fields: []
};

let selectedBuilderCategoryIdx = 0;
let builderGroupFilter = 'ALL';
let hasUnsavedBuilderChanges = false;
let adminProjectReportsCache = [];

// State Filter Panel Audit Evaluator
let adminFilterMode = 'ALL'; // ALL, AWARD_ONLY, REGULAR_ONLY, SHORTLISTED
let adminFilterChapter = 'ALL';
let adminFilterCategory = 'ALL';
let adminSearchQuery = '';

function resolveCategoryGroup(catObj) {
    if (catObj && typeof catObj === 'object' && catObj.group) {
        return String(catObj.group).toUpperCase();
    }
    const code = String(catObj?.code || '').toUpperCase();
    const name = String(catObj?.name || catObj || '').toUpperCase();
    if (code.startsWith('BOB') || name.startsWith('BOB')) return 'BOB';
    if (code.startsWith('SEN') || name.startsWith('SENATOR')) return 'SENATOR';
    return 'PROGRAM';
}

function getAllGroups() {
    const groups = Array.isArray(builderSchema.category_groups) && builderSchema.category_groups.length > 0
        ? [...builderSchema.category_groups]
        : [...DEFAULT_GROUPS];

    (builderSchema.award_categories || []).forEach(cat => {
        const gKey = resolveCategoryGroup(cat);
        if (!groups.some(g => g.key === gKey)) {
            groups.push({ key: gKey, label: gKey, badgeClass: 'bg-emerald-100 text-emerald-800' });
        }
    });
    return groups;
}

function markBuilderDirty() {
    hasUnsavedBuilderChanges = true;
    const badge = document.getElementById('builderUnsavedBadge');
    if (badge) badge.classList.remove('hidden');

    ['btnSaveProjectBuilderTop', 'btnSaveProjectBuilderBottom'].forEach(btnId => {
        const btn = document.getElementById(btnId);
        if (btn) {
            btn.classList.remove('bg-emerald-600', 'hover:bg-emerald-700');
            btn.classList.add('bg-amber-600', 'hover:bg-amber-700', 'ring-2', 'ring-amber-300');
        }
    });
}

function resetBuilderDirty() {
    hasUnsavedBuilderChanges = false;
    const badge = document.getElementById('builderUnsavedBadge');
    if (badge) badge.classList.add('hidden');

    ['btnSaveProjectBuilderTop', 'btnSaveProjectBuilderBottom'].forEach(btnId => {
        const btn = document.getElementById(btnId);
        if (btn) {
            btn.classList.remove('bg-amber-600', 'hover:bg-amber-700', 'ring-2', 'ring-amber-300');
            btn.classList.add('bg-emerald-600', 'hover:bg-emerald-700');
        }
    });
}

export async function loadProjectFormBuilder() {
    const container = document.getElementById('projectReportBuilderContainer');
    if (!container) return;

    container.innerHTML = `<div class="p-6 text-center text-xs text-slate-400"><i class="fa-solid fa-spinner animate-spin mr-1"></i> Memuat Form Builder...</div>`;

    try {
        const res = await fetchAPI('/project-reports/schema');
        if (res && res.ok) {
            const data = await res.json();
            const rawCats = Array.isArray(data.award_categories) ? data.award_categories : [];
            const normalizedCats = rawCats.map(c => {
                if (typeof c === 'string') {
                    return { code: `CAT_${Date.now()}`, name: c, group: resolveCategoryGroup(c), objective: '', sections: [] };
                }
                return { ...c, group: resolveCategoryGroup(c) };
            });

            const metaGroupsField = (data.fields || []).find(f => f && f.key === '_category_groups_meta');
            const savedGroups = metaGroupsField && Array.isArray(metaGroupsField.groups)
                ? metaGroupsField.groups
                : [...DEFAULT_GROUPS];

            builderSchema = {
                title: data.title || 'Project Report Form',
                description: data.description || '',
                deadline: data.deadline || '2026-12-15',
                category_groups: savedGroups,
                award_categories: normalizedCats,
                fields: Array.isArray(data.fields) ? data.fields.filter(f => f && f.key !== '_category_groups_meta') : []
            };
        }
        selectedBuilderCategoryIdx = 0;
        builderGroupFilter = 'ALL';
        hasUnsavedBuilderChanges = false;
        renderProjectFormBuilderUI();
    } catch (err) {
        container.innerHTML = `<div class="p-4 text-xs text-rose-600 bg-rose-50 rounded-xl">Gagal memuat Form Builder: ${err.message}</div>`;
    }
}

function renderProjectFormBuilderUI() {
    const container = document.getElementById('projectReportBuilderContainer');
    if (!container) return;

    const cats = builderSchema.award_categories || [];
    const groups = getAllGroups();

    const filteredWithOriginalIdx = cats
        .map((c, idx) => ({ cat: c, idx }))
        .filter(({ cat }) => builderGroupFilter === 'ALL' || resolveCategoryGroup(cat) === builderGroupFilter);

    if (filteredWithOriginalIdx.length > 0 && !filteredWithOriginalIdx.some(item => item.idx === selectedBuilderCategoryIdx)) {
        selectedBuilderCategoryIdx = filteredWithOriginalIdx[0].idx;
    }

    const activeCat = cats[selectedBuilderCategoryIdx] || null;
    const activeGroup = activeCat ? resolveCategoryGroup(activeCat) : 'PROGRAM';

    const categoryOptionsHtml = filteredWithOriginalIdx.map(({ cat, idx }) => {
        const grpTag = resolveCategoryGroup(cat);
        return `<option value="${idx}" ${idx === selectedBuilderCategoryIdx ? 'selected' : ''}>[${grpTag}] ${cat.name}</option>`;
    }).join('');

    const groupPillsHtml = [
        `<button type="button" onclick="setBuilderGroupFilter('ALL')"
            class="px-3 py-1.5 rounded-xl font-bold text-[11px] transition cursor-pointer ${
                builderGroupFilter === 'ALL' ? 'bg-jci-blue text-white shadow-2xs' : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
            }">Semua (${cats.length})</button>`,
        ...groups.map(g => {
            const cnt = cats.filter(c => resolveCategoryGroup(c) === g.key).length;
            const isAct = builderGroupFilter === g.key;
            return `
                <button type="button" onclick="setBuilderGroupFilter('${g.key}')"
                    class="px-3 py-1.5 rounded-xl font-bold text-[11px] transition cursor-pointer ${
                        isAct ? 'bg-jci-blue text-white shadow-2xs' : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                    }">
                    ${g.label} (${cnt})
                </button>
            `;
        })
    ].join('');

    const groupSelectOptionsHtml = groups.map(g =>
        `<option value="${g.key}" ${activeGroup === g.key ? 'selected' : ''}>${g.label}</option>`
    ).join('');

    let categoryEditorHtml = '<p class="text-xs text-slate-400 py-4 text-center">Belum ada kategori pada kelompok ini. Klik <strong>+ Tambah Kategori</strong> untuk membuat kategori baru.</p>';
    if (activeCat && typeof activeCat === 'object' && filteredWithOriginalIdx.length > 0) {
        const extraField = activeCat.extra_opening_field || null;

        const sectionsHtml = (activeCat.sections || []).map((sec, sIdx) => `
            <div class="p-4 bg-white border border-slate-200 rounded-2xl space-y-3">
                <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
                    <div class="flex items-center gap-2 flex-1 min-w-[200px]">
                        <span class="text-xs font-extrabold text-jci-blue">Seksi #${sIdx + 1}:</span>
                        <input type="text" value="${sec.title || ''}"
                            oninput="updateAwardSection(${sIdx}, 'title', this.value)"
                            class="flex-1 p-1.5 bg-slate-50 border border-slate-200 rounded-lg font-bold text-xs text-slate-800">
                    </div>
                    <div class="flex items-center gap-2">
                        <span class="text-[11px] font-bold text-slate-500">Bobot (%):</span>
                        <input type="number" value="${sec.weight || 0}"
                            oninput="updateAwardSection(${sIdx}, 'weight', parseInt(this.value || 0, 10))"
                            class="w-16 p-1.5 bg-slate-50 border border-slate-200 rounded-lg font-extrabold text-xs text-emerald-700 text-center">
                        <button type="button" onclick="removeAwardSection(${sIdx})"
                            class="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg text-xs cursor-pointer" title="Hapus Seksi">
                            <i class="fa-solid fa-trash-can"></i>
                        </button>
                    </div>
                </div>

                <div class="space-y-2.5">
                    ${(sec.questions || []).map((q, qIdx) => `
                        <div class="p-3 bg-slate-50 border border-slate-200/80 rounded-xl space-y-2">
                            <div class="flex items-center justify-between gap-2">
                                <span class="text-[10px] font-extrabold text-slate-500">Pertanyaan #${qIdx + 1}</span>
                                <button type="button" onclick="removeAwardQuestion(${sIdx}, ${qIdx})"
                                    class="text-rose-500 hover:text-rose-700 text-[11px] font-bold cursor-pointer">
                                    <i class="fa-solid fa-xmark"></i> Hapus
                                </button>
                            </div>
                            <input type="text" value="${q.question || ''}"
                                oninput="updateAwardQuestion(${sIdx}, ${qIdx}, 'question', this.value)"
                                placeholder="Teks pertanyaan..."
                                class="w-full p-2 bg-white border border-slate-200 rounded-lg font-bold text-xs text-slate-800">
                            <textarea rows="2" oninput="updateAwardQuestion(${sIdx}, ${qIdx}, 'expected', this.value)"
                                placeholder="Expected Content (petunjuk jawaban untuk chapter)..."
                                class="w-full p-2 bg-white border border-slate-200 rounded-lg font-medium text-[11px] text-slate-600">${q.expected || ''}</textarea>
                        </div>
                    `).join('')}
                    <button type="button" onclick="addAwardQuestion(${sIdx})"
                        class="px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-jci-blue font-bold rounded-lg text-[11px] cursor-pointer">
                        <i class="fa-solid fa-plus mr-1"></i> Tambah Pertanyaan di Seksi Ini
                    </button>
                </div>
            </div>
        `).join('');

        categoryEditorHtml = `
            <div class="space-y-4">
                <div class="grid grid-cols-1 md:grid-cols-12 gap-3">
                    <div class="md:col-span-6">
                        <label class="block font-bold text-slate-700 mb-1">Nama Kategori</label>
                        <input type="text" value="${activeCat.name || ''}"
                            oninput="updateActiveAwardCategory('name', this.value)"
                            class="w-full p-2.5 bg-white border border-slate-200 rounded-xl font-extrabold text-slate-800">
                    </div>
                    <div class="md:col-span-4">
                        <label class="block font-bold text-slate-700 mb-1">Kelompok Filter Kategori</label>
                        <select onchange="updateActiveAwardCategory('group', this.value); renderProjectFormBuilderUI();"
                            class="w-full p-2.5 bg-white border border-blue-200 rounded-xl font-extrabold text-jci-blue cursor-pointer">
                            ${groupSelectOptionsHtml}
                        </select>
                    </div>
                    <div class="md:col-span-2 flex items-end">
                        <button type="button" onclick="deleteSelectedAwardCategory()"
                            class="w-full p-2.5 bg-rose-50 hover:bg-rose-100 text-rose-600 font-bold rounded-xl text-xs cursor-pointer">
                            <i class="fa-solid fa-trash-can mr-1"></i> Hapus
                        </button>
                    </div>
                    <div class="md:col-span-12">
                        <label class="block font-bold text-slate-700 mb-1">Objective Kategori</label>
                        <textarea rows="2" oninput="updateActiveAwardCategory('objective', this.value)"
                            class="w-full p-2.5 bg-white border border-slate-200 rounded-xl font-medium text-slate-700">${activeCat.objective || ''}</textarea>
                    </div>
                    <div class="md:col-span-12">
                        <label class="block font-bold text-slate-700 mb-1">Pertanyaan Pembuka Tambahan / Extra Opening Field (Opsional, misal: Nama Kandidat / Alasan Nominasi)</label>
                        <input type="text" value="${extraField ? extraField.label : ''}"
                            oninput="updateActiveExtraOpeningField(this.value)"
                            placeholder="Kosongkan jika tidak perlu (contoh: Mention One Name For the Candidate)"
                            class="w-full p-2.5 bg-white border border-slate-200 rounded-xl font-medium text-slate-800">
                    </div>
                </div>

                <div class="flex items-center justify-between pt-2">
                    <span class="font-extrabold text-xs text-slate-700 uppercase">Seksi & Kriteria Penilaian (${(activeCat.sections || []).length} Seksi)</span>
                    <button type="button" onclick="addAwardSection()"
                        class="px-3 py-1.5 bg-jci-blue text-white font-bold rounded-xl text-xs cursor-pointer">
                        <i class="fa-solid fa-plus mr-1"></i> Tambah Seksi Penilaian
                    </button>
                </div>

                <div class="space-y-3">${sectionsHtml}</div>
            </div>
        `;
    }

    const dirtyBadgeClass = hasUnsavedBuilderChanges ? '' : 'hidden';
    const saveBtnColor = hasUnsavedBuilderChanges
        ? 'bg-amber-600 hover:bg-amber-700 ring-2 ring-amber-300'
        : 'bg-emerald-600 hover:bg-emerald-700';

    container.innerHTML = `
        <div class="space-y-6 text-xs">
            <div class="sticky top-0 z-20 bg-white/95 backdrop-blur-xs flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 py-3">
                <div>
                    <div class="flex items-center gap-2">
                        <h4 class="font-extrabold text-slate-900 text-sm flex items-center gap-2">
                            <i class="fa-solid fa-hammer text-jci-blue"></i> National Assessor: Project Report & Award Form Builder
                        </h4>
                        <span id="builderUnsavedBadge" class="${dirtyBadgeClass} px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300 text-[10px] font-extrabold animate-pulse">
                            • Perubahan Belum Disimpan
                        </span>
                    </div>
                    <p class="text-xs text-slate-500 mt-0.5">Kelola kelompok filter, tambah kategori baru, dan susun pertanyaan lalu klik <strong>Save Changes</strong>.</p>
                </div>
                <div class="flex items-center gap-2">
                    <button type="button" onclick="discardProjectFormBuilderChanges()"
                        class="px-3.5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs transition cursor-pointer flex items-center gap-1.5">
                        <i class="fa-solid fa-rotate-left"></i> Reset
                    </button>
                    <button type="button" id="btnSaveProjectBuilderTop" onclick="saveProjectFormBuilder()"
                        class="px-4 py-2.5 ${saveBtnColor} text-white font-extrabold rounded-xl text-xs shadow-xs transition cursor-pointer flex items-center gap-1.5">
                        <i class="fa-solid fa-floppy-disk"></i> Save Changes
                    </button>
                </div>
            </div>

            <div class="grid grid-cols-1 md:grid-cols-3 gap-4 bg-blue-50/50 p-4 rounded-2xl border border-blue-100">
                <div class="md:col-span-2">
                    <label class="block font-bold text-slate-700 mb-1">Judul Portal Project Report</label>
                    <input type="text" id="builderFormTitle" value="${builderSchema.title}"
                        oninput="updateBuilderGeneral('title', this.value)"
                        class="w-full p-2.5 bg-white border border-slate-200 rounded-xl font-bold text-slate-800">
                </div>
                <div>
                    <label class="block font-bold text-slate-700 mb-1">Batas Waktu (Deadline)</label>
                    <input type="date" id="builderFormDeadline" value="${builderSchema.deadline}"
                        onchange="updateBuilderGeneral('deadline', this.value)"
                        class="w-full p-2.5 bg-white border border-slate-200 rounded-xl font-bold text-rose-700">
                </div>
                <div class="md:col-span-3">
                    <label class="block font-bold text-slate-700 mb-1">Deskripsi / Instruksi Umum</label>
                    <textarea id="builderFormDesc" rows="2"
                        oninput="updateBuilderGeneral('description', this.value)"
                        class="w-full p-2.5 bg-white border border-slate-200 rounded-xl font-medium text-slate-700">${builderSchema.description}</textarea>
                </div>
            </div>

            <div class="bg-slate-50 p-4 rounded-2xl border border-slate-200 space-y-4">
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <div class="flex flex-wrap items-center gap-1.5">
                        ${groupPillsHtml}
                    </div>
                    <div class="flex flex-wrap items-center gap-2">
                        <button type="button" onclick="addNewCategoryGroup()"
                            class="px-3 py-2 bg-white hover:bg-slate-100 text-jci-blue border border-blue-200 font-bold rounded-xl text-xs cursor-pointer">
                            <i class="fa-solid fa-folder-plus mr-1"></i> + Kelompok Filter
                        </button>
                        <button type="button" onclick="openAddCategoryModal()"
                            class="px-3.5 py-2 bg-amber-500 hover:bg-amber-600 text-white font-extrabold rounded-xl text-xs cursor-pointer shadow-2xs">
                            <i class="fa-solid fa-plus mr-1"></i> + Tambah Kategori
                        </button>
                    </div>
                </div>

                <div id="addNewCategoryInlineBox" class="hidden p-4 rounded-2xl bg-amber-50 border-2 border-amber-300 space-y-3">
                    <div class="flex items-center justify-between">
                        <h5 class="font-extrabold text-amber-950 text-xs flex items-center gap-1.5">
                            <i class="fa-solid fa-circle-plus text-amber-600"></i> Buat Kategori Report / Award Baru
                        </h5>
                        <button type="button" onclick="closeAddCategoryModal()" class="text-slate-500 hover:text-slate-800 text-xs cursor-pointer">
                            <i class="fa-solid fa-xmark"></i>
                        </button>
                    </div>
                    <div class="grid grid-cols-1 md:grid-cols-12 gap-3">
                        <div class="md:col-span-7">
                            <label class="block font-bold text-amber-950 mb-1">Nama Kategori Baru <span class="text-rose-500">*</span></label>
                            <input type="text" id="newCatNameInput" placeholder="Contoh: Program 10. Best Public Relations & Branding Program"
                                class="w-full p-2.5 bg-white border border-amber-300 rounded-xl font-bold text-slate-800">
                        </div>
                        <div class="md:col-span-5">
                            <label class="block font-bold text-amber-950 mb-1">Masuk ke Kelompok Filter <span class="text-rose-500">*</span></label>
                            <select id="newCatGroupSelect" class="w-full p-2.5 bg-white border border-amber-300 rounded-xl font-extrabold text-jci-blue">
                                ${groups.map(g => `<option value="${g.key}" ${builderGroupFilter === g.key ? 'selected' : ''}>${g.label}</option>`).join('')}
                            </select>
                        </div>
                        <div class="md:col-span-12">
                            <label class="block font-bold text-amber-950 mb-1">Objective / Tujuan Kategori</label>
                            <textarea id="newCatObjectiveInput" rows="2" placeholder="Jelaskan tujuan penghargaan atau kriteria utama kategori ini..."
                                class="w-full p-2.5 bg-white border border-amber-300 rounded-xl font-medium text-slate-800"></textarea>
                        </div>
                        <div class="md:col-span-12">
                            <label class="block font-bold text-amber-950 mb-1">Pertanyaan Pembuka Tambahan (Opsional)</label>
                            <input type="text" id="newCatExtraFieldInput" placeholder="Contoh: Mention One Name For the Candidate (kosongkan jika tidak perlu)"
                                class="w-full p-2.5 bg-white border border-amber-300 rounded-xl font-medium text-slate-800">
                        </div>
                    </div>
                    <div class="flex items-center justify-end gap-2 pt-1">
                        <button type="button" onclick="closeAddCategoryModal()" class="px-3.5 py-2 bg-white text-slate-600 font-bold rounded-xl text-xs cursor-pointer">Batal</button>
                        <button type="button" onclick="confirmAddNewAwardCategory()" class="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white font-extrabold rounded-xl text-xs cursor-pointer">
                            <i class="fa-solid fa-check mr-1"></i> Tambahkan Kategori
                        </button>
                    </div>
                </div>

                <div class="border-b border-slate-200 pb-3">
                    <label class="block font-extrabold text-amber-800 mb-1">
                        <i class="fa-solid fa-trophy text-amber-500 mr-1"></i> Pilih Kategori untuk Diedit (${filteredWithOriginalIdx.length} ditampilkan):
                    </label>
                    <select onchange="selectBuilderCategory(this.value)"
                        class="w-full p-2.5 bg-white border border-amber-300 rounded-xl font-extrabold text-slate-800 cursor-pointer">
                        ${categoryOptionsHtml}
                    </select>
                </div>

                ${categoryEditorHtml}
            </div>

            <div class="pt-4 border-t border-slate-200 flex items-center justify-between gap-3">
                <span class="text-[11px] text-slate-500">Pastikan seluruh perubahan sudah disimpan sebelum berpindah halaman.</span>
                <button type="button" id="btnSaveProjectBuilderBottom" onclick="saveProjectFormBuilder()"
                    class="px-5 py-2.5 ${saveBtnColor} text-white font-extrabold rounded-xl text-xs shadow-sm transition cursor-pointer flex items-center gap-1.5">
                    <i class="fa-solid fa-floppy-disk"></i> Save Changes
                </button>
            </div>
        </div>
    `;
}

export function setBuilderGroupFilter(grp) {
    builderGroupFilter = grp;
    renderProjectFormBuilderUI();
}

export function addNewCategoryGroup() {
    const label = prompt("Masukkan nama Kelompok Filter baru (contoh: Special Awards):");
    if (!label || !label.trim()) return;
    const key = label.trim().toUpperCase().replace(/[^A-Z0-9]+/g, '_');
    const groups = getAllGroups();
    if (groups.some(g => g.key === key)) {
        alert("Kelompok dengan nama tersebut sudah ada.");
        return;
    }
    builderSchema.category_groups = [
        ...groups,
        { key, label: label.trim(), badgeClass: 'bg-emerald-100 text-emerald-800' }
    ];
    builderGroupFilter = key;
    markBuilderDirty();
    renderProjectFormBuilderUI();
}

export function openAddCategoryModal() {
    document.getElementById('addNewCategoryInlineBox')?.classList.remove('hidden');
    document.getElementById('newCatNameInput')?.focus();
}

export function closeAddCategoryModal() {
    document.getElementById('addNewCategoryInlineBox')?.classList.add('hidden');
}

export function confirmAddNewAwardCategory() {
    const name = document.getElementById('newCatNameInput')?.value.trim();
    const group = document.getElementById('newCatGroupSelect')?.value || 'PROGRAM';
    const objective = document.getElementById('newCatObjectiveInput')?.value.trim() || '';
    const extraLabel = document.getElementById('newCatExtraFieldInput')?.value.trim() || '';

    if (!name) {
        alert("Nama Kategori wajib diisi!");
        return;
    }

    const newCat = {
        code: `${group}_${Date.now()}`,
        name,
        group,
        objective,
        sections: [
            {
                title: 'Program Objectives & Strategic Execution',
                weight: 100,
                questions: [
                    {
                        key: `q_${Date.now()}`,
                        question: 'What were the primary objectives of this program / nomination?',
                        expected: 'Clearly articulate the primary goals, measurable outcomes, and alignment with JCI mission.'
                    }
                ]
            }
        ]
    };

    if (extraLabel) {
        newCat.extra_opening_field = {
            key: `extra_${Date.now()}`,
            label: extraLabel,
            type: 'text',
            placeholder: extraLabel
        };
    }

    builderSchema.award_categories.push(newCat);
    builderGroupFilter = group;
    selectedBuilderCategoryIdx = builderSchema.award_categories.length - 1;
    markBuilderDirty();
    renderProjectFormBuilderUI();
}

export function updateBuilderGeneral(prop, val) {
    builderSchema[prop] = val;
    markBuilderDirty();
}

export function selectBuilderCategory(idx) {
    selectedBuilderCategoryIdx = parseInt(idx, 10) || 0;
    renderProjectFormBuilderUI();
}

export function deleteSelectedAwardCategory() {
    if (!confirm('Hapus kategori ini beserta seluruh pertanyaannya?')) return;
    builderSchema.award_categories.splice(selectedBuilderCategoryIdx, 1);
    selectedBuilderCategoryIdx = Math.max(0, selectedBuilderCategoryIdx - 1);
    markBuilderDirty();
    renderProjectFormBuilderUI();
}

export function updateActiveAwardCategory(prop, val) {
    const cat = builderSchema.award_categories[selectedBuilderCategoryIdx];
    if (cat && typeof cat === 'object') {
        cat[prop] = val;
        markBuilderDirty();
    }
}

export function updateActiveExtraOpeningField(labelVal) {
    const cat = builderSchema.award_categories[selectedBuilderCategoryIdx];
    if (!cat) return;
    const trimmed = labelVal.trim();
    if (!trimmed) {
        delete cat.extra_opening_field;
    } else {
        cat.extra_opening_field = {
            key: cat.extra_opening_field?.key || `extra_${Date.now()}`,
            label: trimmed,
            type: 'text',
            placeholder: trimmed
        };
    }
    markBuilderDirty();
}

export function addAwardSection() {
    const cat = builderSchema.award_categories[selectedBuilderCategoryIdx];
    if (!cat) return;
    if (!Array.isArray(cat.sections)) cat.sections = [];
    cat.sections.push({
        title: 'Seksi Penilaian Baru',
        weight: 10,
        questions: [{ key: `q_${Date.now()}`, question: 'Pertanyaan baru?', expected: 'Expected content...' }]
    });
    markBuilderDirty();
    renderProjectFormBuilderUI();
}

export function removeAwardSection(sIdx) {
    const cat = builderSchema.award_categories[selectedBuilderCategoryIdx];
    if (cat && Array.isArray(cat.sections)) {
        cat.sections.splice(sIdx, 1);
        markBuilderDirty();
        renderProjectFormBuilderUI();
    }
}

export function updateAwardSection(sIdx, prop, val) {
    const cat = builderSchema.award_categories[selectedBuilderCategoryIdx];
    if (cat && cat.sections && cat.sections[sIdx]) {
        cat.sections[sIdx][prop] = val;
        markBuilderDirty();
    }
}

export function addAwardQuestion(sIdx) {
    const cat = builderSchema.award_categories[selectedBuilderCategoryIdx];
    if (cat && cat.sections && cat.sections[sIdx]) {
        cat.sections[sIdx].questions.push({
            key: `q_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
            question: 'Pertanyaan baru?',
            expected: 'Expected content...'
        });
        markBuilderDirty();
        renderProjectFormBuilderUI();
    }
}

export function removeAwardQuestion(sIdx, qIdx) {
    const cat = builderSchema.award_categories[selectedBuilderCategoryIdx];
    if (cat && cat.sections && cat.sections[sIdx]) {
        cat.sections[sIdx].questions.splice(qIdx, 1);
        markBuilderDirty();
        renderProjectFormBuilderUI();
    }
}

export function updateAwardQuestion(sIdx, qIdx, prop, val) {
    const cat = builderSchema.award_categories[selectedBuilderCategoryIdx];
    if (cat && cat.sections && cat.sections[sIdx] && cat.sections[sIdx].questions[qIdx]) {
        cat.sections[sIdx].questions[qIdx][prop] = val;
        markBuilderDirty();
    }
}

export async function discardProjectFormBuilderChanges() {
    if (hasUnsavedBuilderChanges && !confirm('Batalkan semua perubahan yang belum disimpan dan muat ulang dari database?')) {
        return;
    }
    await loadProjectFormBuilder();
}

export async function saveProjectFormBuilder() {
    const title = document.getElementById('builderFormTitle')?.value.trim() || builderSchema.title || 'Project Report Form';
    const deadline = document.getElementById('builderFormDeadline')?.value || builderSchema.deadline || '2026-12-15';
    const description = document.getElementById('builderFormDesc')?.value.trim() ?? builderSchema.description ?? '';

    const topBtn = document.getElementById('btnSaveProjectBuilderTop');
    const bottomBtn = document.getElementById('btnSaveProjectBuilderBottom');
    [topBtn, bottomBtn].forEach(b => {
        if (b) {
            b.disabled = true;
            b.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Saving...';
        }
    });

    const fieldsPayload = [
        ...(builderSchema.fields || []).filter(f => f && f.key !== '_category_groups_meta'),
        { key: '_category_groups_meta', groups: getAllGroups() }
    ];

    try {
        const res = await fetchAPI('/project-reports/schema', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                title,
                description,
                deadline,
                award_categories: builderSchema.award_categories,
                fields: fieldsPayload
            })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || 'Gagal menyimpan');

        resetBuilderDirty();
        alert(data.message || 'Struktur Form & Pertanyaan Award berhasil disimpan!');
        renderProjectFormBuilderUI();
    } catch (err) {
        alert('Error: ' + err.message);
    } finally {
        [topBtn, bottomBtn].forEach(b => {
            if (b) {
                b.disabled = false;
                b.innerHTML = '<i class="fa-solid fa-floppy-disk"></i> Save Changes';
            }
        });
    }
}

// ==========================================
// PANEL AUDIT PROJECT REPORTS (ASSESSOR)
// ==========================================
export async function loadAdminProjectReports() {
    const container = document.getElementById('projectReportAuditContainer');
    if (!container) return;

    container.innerHTML = `<div class="p-6 text-center text-xs text-slate-400"><i class="fa-solid fa-spinner animate-spin mr-1"></i> Memuat Project Reports...</div>`;

    try {
        const res = await fetchAPI('/project-reports/admin/all');
        adminProjectReportsCache = res && res.ok ? await res.json() : [];
        renderAdminProjectReportsList();
    } catch (err) {
        container.innerHTML = `<div class="p-4 text-xs text-rose-600 bg-rose-50 rounded-xl">Gagal memuat laporan: ${err.message}</div>`;
    }
}

export function setAdminPrFilter(type, val) {
    if (type === 'mode') adminFilterMode = val;
    if (type === 'chapter') adminFilterChapter = val;
    if (type === 'category') adminFilterCategory = val;
    if (type === 'search') adminSearchQuery = val;
    renderAdminProjectReportsList();
}

function renderAdminProjectReportsList() {
    const container = document.getElementById('projectReportAuditContainer');
    if (!container) return;

    const allList = adminProjectReportsCache || [];
    const awardCount = allList.filter(r => r.apply_national_convention).length;
    const regularCount = allList.filter(r => !r.apply_national_convention).length;
    const shortlistedCount = allList.filter(r => r.status === 'Shortlisted for Award').length;

    const uniqueChapters = [...new Set(allList.map(r => r.chapter_name).filter(Boolean))].sort();
    const uniqueCategories = [...new Set(allList.map(r => r.award_category).filter(Boolean))].sort();

    const filteredList = allList.filter(r => {
        if (adminFilterMode === 'AWARD_ONLY' && !r.apply_national_convention) return false;
        if (adminFilterMode === 'REGULAR_ONLY' && r.apply_national_convention) return false;
        if (adminFilterMode === 'SHORTLISTED' && r.status !== 'Shortlisted for Award') return false;
        if (adminFilterChapter !== 'ALL' && r.chapter_name !== adminFilterChapter) return false;
        if (adminFilterCategory !== 'ALL' && r.award_category !== adminFilterCategory) return false;
        if (adminSearchQuery.trim()) {
            const q = adminSearchQuery.toLowerCase();
            const hay = `${r.project_title} ${r.chapter_name} ${r.award_category || ''}`.toLowerCase();
            if (!hay.includes(q)) return false;
        }
        return true;
    });

    const cardsHtml = filteredList.map(rep => {
        const answers = rep.answers_json || {};
        const answersList = Object.entries(answers)
            .filter(([k]) => !k.startsWith('_') && k !== 'best_photos')
            .map(([k, v]) => `
                <div class="bg-slate-50 p-2.5 rounded-xl border border-slate-200/70">
                    <span class="text-[10px] font-bold uppercase text-slate-400 block">${k.replace(/_/g, ' ')}</span>
                    <span class="text-xs font-medium text-slate-800 break-words">${v || '-'}</span>
                </div>
            `).join('');

        return `
            <div class="border border-slate-200 rounded-2xl p-4 space-y-3 bg-white shadow-2xs">
                <div class="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-3">
                    <div>
                        <div class="flex flex-wrap items-center gap-1.5">
                            <span class="px-2.5 py-0.5 rounded-lg bg-blue-50 text-jci-blue font-extrabold text-[11px]">${rep.chapter_name}</span>
                            <span class="px-2.5 py-0.5 rounded-lg bg-slate-100 text-slate-700 font-bold text-[11px]">${rep.award_category || 'General'}</span>
                            ${rep.apply_national_convention ? `
                                <span class="px-2.5 py-0.5 rounded-lg bg-amber-100 text-amber-900 border border-amber-300 font-extrabold text-[11px] inline-flex items-center gap-1">
                                    <i class="fa-solid fa-trophy text-amber-600"></i> Apply Award
                                </span>
                            ` : ''}
                        </div>
                        <h5 class="font-extrabold text-sm text-slate-900 mt-1.5">${rep.project_title}</h5>
                    </div>
                    <div class="flex items-center gap-2">
                        <div class="relative">
                            <button type="button" onclick="togglePrExportMenu('adminPrExportMenu_${rep.id}', event)"
                                class="px-3 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-[11px] cursor-pointer inline-flex items-center gap-1.5">
                                <i class="fa-solid fa-file-export text-slate-500"></i> Export <i class="fa-solid fa-chevron-down text-[9px]"></i>
                            </button>
                            <div id="adminPrExportMenu_${rep.id}"
                                class="pr-export-dropdown hidden absolute right-0 top-full mt-1.5 w-48 bg-white border border-slate-200 rounded-2xl shadow-xl py-1.5 z-30">
                                <a href="/project-reports/${rep.id}/export/pdf" target="_blank"
                                    class="flex items-center gap-2 px-3.5 py-2 hover:bg-rose-50 text-slate-700 hover:text-rose-700 font-bold text-xs">
                                    <i class="fa-solid fa-file-pdf text-rose-600 w-4 text-center"></i> Export PDF Dossier
                                </a>
                                <a href="/project-reports/${rep.id}/export/pptx" target="_blank"
                                    class="flex items-center gap-2 px-3.5 py-2 hover:bg-orange-50 text-slate-700 hover:text-orange-700 font-bold text-xs">
                                    <i class="fa-solid fa-file-powerpoint text-orange-600 w-4 text-center"></i> Export PowerPoint
                                </a>
                            </div>
                        </div>
                        <span class="px-2.5 py-1 rounded-full text-[11px] font-extrabold bg-slate-100 text-slate-700">${rep.status} (${rep.evaluator_score} pts)</span>
                    </div>
                </div>

                ${rep.award_pitch ? `
                    <div class="p-3 rounded-xl bg-amber-50/80 border border-amber-200 text-xs text-amber-950">
                        <strong>Award Highlight:</strong> ${rep.award_pitch}
                    </div>
                ` : ''}

                <div class="grid grid-cols-1 md:grid-cols-2 gap-2">${answersList}</div>

                <div class="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-2 text-xs">
                    <input type="number" id="pr_score_${rep.id}" value="${rep.evaluator_score || 0}" placeholder="Score"
                        class="w-24 p-2 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-800">
                    <select id="pr_status_${rep.id}" class="p-2 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-800">
                        <option value="Submitted" ${rep.status === 'Submitted' ? 'selected' : ''}>Submitted</option>
                        <option value="Shortlisted for Award" ${rep.status === 'Shortlisted for Award' ? 'selected' : ''}>🏆 Shortlisted for Award</option>
                        <option value="Approved" ${rep.status === 'Approved' ? 'selected' : ''}>🟢 Approved</option>
                        <option value="Revision Requested" ${rep.status === 'Revision Requested' ? 'selected' : ''}>🟡 Revision Requested</option>
                        <option value="Rejected" ${rep.status === 'Rejected' ? 'selected' : ''}>🔴 Rejected</option>
                    </select>
                    <input type="text" id="pr_notes_${rep.id}" value="${rep.evaluator_notes || ''}" placeholder="Catatan evaluator..."
                        class="flex-1 min-w-[180px] p-2 bg-slate-50 border border-slate-200 rounded-xl font-medium">
                    <button type="button" onclick="submitProjectReportReview(${rep.id})"
                        class="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl cursor-pointer">
                        Simpan Nilai
                    </button>
                </div>
            </div>
        `;
    }).join('');

    container.innerHTML = `
        <div class="space-y-4">
            <div class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                <div>
                    <h4 class="font-extrabold text-slate-900 text-sm flex items-center gap-2">
                        <i class="fa-solid fa-trophy text-amber-500"></i> Audit Project Reports & National Convention Award Nominees
                    </h4>
                    <p class="text-xs text-slate-500">Menampilkan <strong>${filteredList.length}</strong> dari ${allList.length} laporan masuk.</p>
                </div>

                <div class="flex flex-wrap items-center gap-1.5 text-xs">
                    <button type="button" onclick="setAdminPrFilter('mode', 'ALL')"
                        class="px-3 py-1.5 rounded-xl font-bold cursor-pointer ${adminFilterMode === 'ALL' ? 'bg-jci-blue text-white' : 'bg-slate-100 text-slate-600'}">
                        Semua (${allList.length})
                    </button>
                    <button type="button" onclick="setAdminPrFilter('mode', 'AWARD_ONLY')"
                        class="px-3 py-1.5 rounded-xl font-bold cursor-pointer ${adminFilterMode === 'AWARD_ONLY' ? 'bg-amber-500 text-white' : 'bg-amber-50 text-amber-800 border border-amber-200'}">
                        🏆 Apply Award (${awardCount})
                    </button>
                    <button type="button" onclick="setAdminPrFilter('mode', 'REGULAR_ONLY')"
                        class="px-3 py-1.5 rounded-xl font-bold cursor-pointer ${adminFilterMode === 'REGULAR_ONLY' ? 'bg-slate-700 text-white' : 'bg-slate-100 text-slate-600'}">
                        Regular (${regularCount})
                    </button>
                    <button type="button" onclick="setAdminPrFilter('mode', 'SHORTLISTED')"
                        class="px-3 py-1.5 rounded-xl font-bold cursor-pointer ${adminFilterMode === 'SHORTLISTED' ? 'bg-emerald-600 text-white' : 'bg-emerald-50 text-emerald-800 border border-emerald-200'}">
                        Shortlisted (${shortlistedCount})
                    </button>
                </div>
            </div>

            <div class="grid grid-cols-1 md:grid-cols-12 gap-2.5 bg-slate-50 p-3 rounded-2xl border border-slate-200 text-xs">
                <div class="md:col-span-3">
                    <select onchange="setAdminPrFilter('chapter', this.value)"
                        class="w-full p-2 bg-white border border-slate-200 rounded-xl font-bold text-slate-700 cursor-pointer">
                        <option value="ALL" ${adminFilterChapter === 'ALL' ? 'selected' : ''}>📍 Semua Chapter (${uniqueChapters.length})</option>
                        ${uniqueChapters.map(ch => `<option value="${ch}" ${adminFilterChapter === ch ? 'selected' : ''}>JCI ${ch.replace(/^JCI\s+/i, '')}</option>`).join('')}
                    </select>
                </div>
                <div class="md:col-span-5">
                    <select onchange="setAdminPrFilter('category', this.value)"
                        class="w-full p-2 bg-white border border-slate-200 rounded-xl font-bold text-slate-700 cursor-pointer">
                        <option value="ALL" ${adminFilterCategory === 'ALL' ? 'selected' : ''}>🏷️ Semua Kategori (${uniqueCategories.length})</option>
                        ${uniqueCategories.map(cat => `<option value="${cat}" ${adminFilterCategory === cat ? 'selected' : ''}>${cat}</option>`).join('')}
                    </select>
                </div>
                <div class="md:col-span-4">
                    <input type="text" value="${adminSearchQuery}" oninput="setAdminPrFilter('search', this.value)"
                        placeholder="Cari judul proyek / kandidat..."
                        class="w-full p-2 bg-white border border-slate-200 rounded-xl font-medium text-slate-700">
                </div>
            </div>

            <div class="space-y-3">
                ${cardsHtml || '<div class="p-8 text-center text-xs text-slate-400 bg-slate-50 rounded-2xl border border-slate-200">Tidak ada laporan yang cocok dengan filter saat ini.</div>'}
            </div>
        </div>
    `;
}

export async function submitProjectReportReview(reportId) {
    const score = parseInt(document.getElementById(`pr_score_${reportId}`)?.value || '0', 10);
    const status = document.getElementById(`pr_status_${reportId}`)?.value || 'Approved';
    const notes = document.getElementById(`pr_notes_${reportId}`)?.value || '';

    try {
        const res = await fetchAPI(`/project-reports/admin/review/${reportId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ status, evaluator_score: score, evaluator_notes: notes })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || 'Gagal menyimpan review');
        alert(data.message || 'Penilaian tersimpan!');
        await loadAdminProjectReports();
    } catch (err) {
        alert('Error: ' + err.message);
    }
}

window.loadProjectFormBuilder = loadProjectFormBuilder;
window.setBuilderGroupFilter = setBuilderGroupFilter;
window.addNewCategoryGroup = addNewCategoryGroup;
window.openAddCategoryModal = openAddCategoryModal;
window.closeAddCategoryModal = closeAddCategoryModal;
window.confirmAddNewAwardCategory = confirmAddNewAwardCategory;
window.updateBuilderGeneral = updateBuilderGeneral;
window.selectBuilderCategory = selectBuilderCategory;
window.deleteSelectedAwardCategory = deleteSelectedAwardCategory;
window.updateActiveAwardCategory = updateActiveAwardCategory;
window.updateActiveExtraOpeningField = updateActiveExtraOpeningField;
window.addAwardSection = addAwardSection;
window.removeAwardSection = removeAwardSection;
window.updateAwardSection = updateAwardSection;
window.addAwardQuestion = addAwardQuestion;
window.removeAwardQuestion = removeAwardQuestion;
window.updateAwardQuestion = updateAwardQuestion;
window.discardProjectFormBuilderChanges = discardProjectFormBuilderChanges;
window.saveProjectFormBuilder = saveProjectFormBuilder;
window.loadAdminProjectReports = loadAdminProjectReports;
window.setAdminPrFilter = setAdminPrFilter;
window.submitProjectReportReview = submitProjectReportReview;