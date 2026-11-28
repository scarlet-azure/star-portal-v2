import { fetchAPI } from './api.js';

let activeKpiTemplateSchema = [];
let kpiEvidenceFilesMap = {}; // Menyimpan array URL file yang diupload per fieldKey
let subInputOptionsRegistry = {}; // Menyimpan daftar opsi untuk paired_list

export async function renderDynamicKpiForm() {
    const navContainer = document.getElementById('dynamicKpiTabNav');
    const formContainer = document.getElementById('dynamicKpiTabContainer');

    if (!navContainer || !formContainer) return;

    try {
        let res = await fetchAPI('/kpi/schema');
        if (!res || !res.ok) res = await fetchAPI('/kpi/template');

        if (!res || !res.ok) {
            formContainer.innerHTML = `<div class="p-6 text-center text-xs text-rose-500 bg-rose-50 rounded-xl border border-rose-200">Gagal memuat template KPI.</div>`;
            return;
        }

        activeKpiTemplateSchema = await res.json();
        kpiEvidenceFilesMap = {};
        subInputOptionsRegistry = {};

        if (!Array.isArray(activeKpiTemplateSchema) || activeKpiTemplateSchema.length === 0) {
            navContainer.innerHTML = '';
            formContainer.innerHTML = `<div class="p-8 text-center text-xs text-slate-400 bg-slate-50 rounded-xl border border-slate-200">Belum ada struktur form KPI template.</div>`;
            return;
        }

        const tabs = activeKpiTemplateSchema;

        // Buat string HTML untuk options dropdown
        const optionsHtml = tabs.map((tab, idx) => 
            `<option value="${idx}" class="text-slate-900 bg-white font-bold">Aspek #${idx + 1}: ${tab.title || tab.id}</option>`
        ).join('');

        // Buat string HTML untuk tombol desktop
        const buttonsHtml = tabs.map((tab, idx) => {
            const isActive = idx === 0; // atau sesuaikan dengan tab aktif saat ini
            return `
                <button type="button" 
                        onclick="switchDynamicKpiTab(${idx})" 
                        id="kpi-dyn-btn-${idx}" 
                        class="dynamic-kpi-tab-btn px-3.5 py-2 font-bold text-xs rounded-xl transition whitespace-nowrap cursor-pointer ${
                            idx === 0 
                                ? 'bg-emerald-600 text-white shadow-xs' 
                                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }">
                    ${tab.title || tab.id}
                </button>
            `;
        }).join('');

        navContainer.innerHTML = `
            <!-- Tampilan Dropdown Khusus Layar di bawah XL (< xl) -->
            <div class="block xl:hidden w-full mb-4">
                <div class="bg-gradient-to-r from-slate-900 to-emerald-900 p-3.5 rounded-2xl shadow-md border border-white/10 space-y-1.5">
                    <label class="block font-extrabold text-emerald-400 uppercase tracking-wider text-[10px] flex items-center gap-1.5">
                        <i class="fa-solid fa-list-check"></i> Pilih Aspek Penilaian KPI
                    </label>
                    <div class="relative">
                        <select id="mobileKpiTabSelect" onchange="switchDynamicKpiTab(this.value)" class="w-full p-3 bg-white text-slate-900 border-2 border-emerald-500 rounded-xl font-extrabold text-xs focus:ring-4 focus:ring-emerald-500/30 focus:outline-none appearance-none cursor-pointer shadow-inner">
                            ${optionsHtml}
                        </select>
                        <div class="absolute inset-y-0 right-0 flex items-center px-3 pointer-events-none text-emerald-700">
                            <i class="fa-solid fa-chevron-down text-xs font-black"></i>
                        </div>
                    </div>
                </div>
            </div>

            <!-- Tampilan Tombol Tab Mendatar Berkelompok Rapi untuk Desktop (xl ke atas) - Tanpa Kotak Abu-abu -->
            <div class="hidden xl:flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3 w-full">
                ${buttonsHtml}
            </div>
        `;
      
        formContainer.innerHTML = tabs.map((tab, idx) => {
            const fieldsHtml = (tab.fields || []).map(field => renderSingleKpiField(field)).join('');

            return `
                <div id="kpi-dyn-content-${idx}" class="dynamic-kpi-tab-content space-y-4 ${idx === 0 ? '' : 'hidden'}">
                    <div class="flex items-center justify-between border-b border-slate-100 pb-2">
                        <h3 class="font-extrabold text-sm text-slate-800">${tab.title || tab.id}</h3>
                        <span class="text-[10px] font-bold text-slate-400 uppercase">Aspect #${idx + 1} of ${tabs.length}</span>
                    </div>
                    <div class="grid grid-cols-1 gap-4">
                        ${fieldsHtml || '<p class="text-xs text-slate-400 italic">Belum ada field kriteria pada tab ini.</p>'}
                    </div>
                </div>
            `;
        }).join('');

        attachDynamicKpiCalculations();
        await loadExistingKpiSubmission();

    } catch (err) {
        console.error("Gagal memuat dynamic KPI form:", err);
    }
}

function buildOptionsHtml(options = [], selectedVal = '') {
    return `<option value="">-- Pilih Opsi --</option>` + (options || []).map(opt => {
        const optVal = opt.label || opt.value || opt;
        const optScore = opt.score ?? opt.points ?? 0;
        const isSel = String(optVal) === String(selectedVal) ? 'selected' : '';
        return `<option value="${optVal}" ${isSel}>${optVal} (${optScore >= 0 ? '+' + optScore : optScore} pts)</option>`;
    }).join('');
}

function renderSubInputElement(fieldKey, subInput, index, totalSubInputs) {
    const subId = subInput.id || `part_${index + 1}`;
    const subKey = totalSubInputs === 1 ? fieldKey : `${fieldKey}__${subId}`;
    const type = subInput.type || 'text';
    const placeholderText = subInput.label || 'Masukkan isian...';
    const subLabelHtml = subInput.label 
        ? `<label class="block font-bold text-[11px] text-slate-600 mb-1">${subInput.label}</label>` 
        : '';

    subInputOptionsRegistry[subKey] = subInput.options || [];

    let controlHtml = '';

    if (type === 'select' && Array.isArray(subInput.options)) {
        controlHtml = `
            <select id="kpi_${subKey}" name="${subKey}" data-key="${subKey}" class="kpi-dynamic-input w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-medium text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none">
                ${buildOptionsHtml(subInput.options)}
            </select>
        `;
    } else if (type === 'paired_list') {
        // FITUR 4: Dynamic List Berpasangan dengan Select Sebaris (abc - select 1, def - select 2)
        controlHtml = `
            <div class="space-y-2" id="paired_list_container_${subKey}" data-paired-key="${subKey}">
                <div class="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 paired-list-row">
                    <input type="text" placeholder="${placeholderText} 1..." oninput="calculateEstimatedKpiScore()" class="paired-row-text sm:w-3/5 p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-medium text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none">
                    <select onchange="calculateEstimatedKpiScore()" class="paired-row-select sm:w-2/5 p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-700 text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none">
                        ${buildOptionsHtml(subInput.options)}
                    </select>
                    <button type="button" onclick="addKpiPairedRow('${subKey}')" class="px-3.5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shrink-0 cursor-pointer">
                        <i class="fa-solid fa-plus"></i> Tambah Baris
                    </button>
                </div>
            </div>
        `;
    } else if (type === 'paired_text_select') {
        // 1 Baris Input Teks + Select Berdampingan
        controlHtml = `
            <div class="flex flex-col sm:flex-row items-stretch sm:items-center gap-2" id="paired_single_${subKey}" data-paired-single-key="${subKey}">
                <input type="text" placeholder="${placeholderText}" oninput="calculateEstimatedKpiScore()" class="paired-single-text sm:w-3/5 p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-medium text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none">
                <select onchange="calculateEstimatedKpiScore()" class="paired-single-select sm:w-2/5 p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-700 text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none">
                    ${buildOptionsHtml(subInput.options)}
                </select>
            </div>
        `;
    } else if (type === 'checkbox') {
        const cbScore = subInput.checkbox_score ?? 0;
        controlHtml = `
            <label class="inline-flex items-center space-x-2.5 p-2.5 bg-slate-50 border border-slate-200 rounded-xl cursor-pointer hover:bg-emerald-50/40 transition w-full">
                <input type="checkbox" id="kpi_${subKey}" name="${subKey}" data-key="${subKey}" class="kpi-dynamic-checkbox w-4 h-4 text-emerald-600 rounded cursor-pointer" onchange="calculateEstimatedKpiScore()">
                <span class="text-xs font-bold text-slate-700">Ya / Sudah Dilaksanakan ${cbScore ? `<span class="text-emerald-600">(+${cbScore} pts)</span>` : ''}</span>
            </label>
        `;
    } else if (type === 'dynamic_list') {
        const ptsPerRow = subInput.score_per_item ?? 0;
        const ptsBadge = ptsPerRow > 0 ? `<span class="text-[10px] font-bold text-emerald-600 ml-1">(+${ptsPerRow} pts / baris terisi)</span>` : '';
        controlHtml = `
            <div class="space-y-2" id="dyn_list_container_${subKey}">
                <div class="flex items-center gap-2 dyn-list-row">
                    <input type="text" name="${subKey}[]" data-parent-key="${subKey}" oninput="calculateEstimatedKpiScore()" placeholder="Isian 1..." class="kpi-dynamic-list-item w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-medium text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none">
                    <button type="button" onclick="addKpiDynamicRow('${subKey}')" class="px-3.5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shrink-0 cursor-pointer">
                        <i class="fa-solid fa-plus"></i> Tambah Baris
                    </button>
                </div>
            </div>
            ${ptsBadge}
        `;
    } else if (type === 'file') {
        const fScore = subInput.file_score ?? 0;
        controlHtml = `
            <div class="flex flex-col sm:flex-row sm:items-center gap-2 bg-slate-50 p-2.5 border border-slate-200 rounded-xl">
                <input type="file" accept="image/*,.pdf,.doc,.docx" onchange="handleKpiInlineFileUpload(this, '${subKey}')" class="text-xs text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-jci-blue file:text-white hover:file:bg-jci-navy cursor-pointer">
                <input type="hidden" id="kpi_${subKey}" name="${subKey}" data-key="${subKey}" class="kpi-dynamic-input">
                <div id="kpi_file_preview_${subKey}" class="text-[11px] text-slate-400 italic">Belum ada file (${fScore > 0 ? `+${fScore} pts` : 'Wajib Lampiran'})</div>
            </div>
        `;
    } else if (type === 'number') {
        controlHtml = `
            <input type="number" id="kpi_${subKey}" name="${subKey}" data-key="${subKey}" placeholder="0" min="0" class="kpi-dynamic-input w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-medium text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none">
        `;
    } else if (type === 'textarea') {
        controlHtml = `
            <textarea id="kpi_${subKey}" name="${subKey}" data-key="${subKey}" rows="3" placeholder="Jelaskan secara rinci..." class="kpi-dynamic-input w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-medium text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none"></textarea>
        `;
    } else {
        controlHtml = `
            <input type="text" id="kpi_${subKey}" name="${subKey}" data-key="${subKey}" placeholder="Masukkan jawaban..." class="kpi-dynamic-input w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-medium text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none">
        `;
    }

    return `
        <div class="space-y-1">
            ${subLabelHtml}
            ${controlHtml}
        </div>
    `;
}

function renderSingleKpiField(field) {
    const key = field.key || field.id;
    const label = field.label || field.title || key;
    const maxPts = field.max_score || field.max_points || field.weight || 0;
    const desc = field.description ? `<p class="text-[11px] text-slate-500 mb-2">${field.description}</p>` : '';

    const subInputs = (Array.isArray(field.sub_inputs) && field.sub_inputs.length > 0)
        ? field.sub_inputs
        : [{
            id: 'part_1',
            type: field.type || (field.options && field.options.length > 0 ? 'select' : 'text'),
            label: '',
            options: field.options || [],
            score_per_item: field.score_per_item || 0,
            checkbox_score: field.max_score || 0
        }];

    const inputsGroupHtml = subInputs.map((si, idx) => renderSubInputElement(key, si, idx, subInputs.length)).join('');

    // FITUR 1: Bukti Berupa Multiple File Upload + Multiple Link URL
    let evidenceInputHtml = '';
    if (field.require_evidence) {
        kpiEvidenceFilesMap[key] = [];
        evidenceInputHtml = `
            <div class="mt-3 pt-3 border-t border-slate-200/80 space-y-2.5 bg-slate-50/70 p-3 rounded-xl border">
                <div class="flex items-center justify-between">
                    <span class="text-[11px] font-extrabold text-slate-700 flex items-center gap-1.5">
                        <i class="fa-solid fa-paperclip text-jci-blue"></i> Lampiran Bukti Pendukung (Bisa Banyak Link & Banyak File)
                    </span>
                    <div class="flex items-center gap-1.5">
                        <button type="button" onclick="addKpiEvidenceLinkRow('${key}')" class="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-jci-blue rounded-lg font-bold text-[10px] transition cursor-pointer">
                            <i class="fa-solid fa-plus"></i> + Tambah Link URL
                        </button>
                        <button type="button" onclick="document.getElementById('kpi_ev_file_input_${key}').click()" class="px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-lg font-bold text-[10px] transition cursor-pointer">
                            <i class="fa-solid fa-cloud-arrow-up"></i> + Upload Berkas/Foto
                        </button>
                        <input type="file" id="kpi_ev_file_input_${key}" multiple class="hidden" onchange="handleKpiMultiEvidenceUpload(this, '${key}')">
                    </div>
                </div>

                <!-- Daftar Input Link URL Bukti -->
                <div id="kpi_ev_links_container_${key}" class="space-y-1.5">
                    <div class="flex items-center gap-2 kpi-ev-link-row">
                        <input type="text" data-ev-link-key="${key}" placeholder="Tautan Google Drive / Dokumen (misal: drive.google.com/...)" class="kpi-ev-link-input w-full p-2 bg-white border border-slate-200 rounded-xl text-xs font-medium focus:outline-none focus:border-jci-blue">
                    </div>
                </div>

                <!-- Daftar Berkas yang Sudah Terupload -->
                <div id="kpi_ev_files_list_${key}" class="space-y-1"></div>
            </div>
        `;
    }

    return `
        <div class="space-y-2.5 bg-white p-4 border border-slate-200 rounded-2xl shadow-2xs">
            <div class="flex items-center justify-between">
                <label class="block font-extrabold text-xs text-slate-800">${label}</label>
                <div class="flex items-center gap-1.5">
                    <span id="kpi_item_earned_${key}" class="text-[10px] font-extrabold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-md">0 pts</span>
                    ${maxPts > 0 ? `<span class="text-[10px] font-bold text-slate-500 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded-md">/ Max: ${maxPts} pts</span>` : ''}
                </div>
            </div>
            ${desc}
            <div class="space-y-3">
                ${inputsGroupHtml}
            </div>
            ${evidenceInputHtml}
        </div>
    `;
}

/**
 * Tambah Baris Link Bukti pada Kriteria KPI
 */
export function addKpiEvidenceLinkRow(fieldKey, val = '') {
    const container = document.getElementById(`kpi_ev_links_container_${fieldKey}`);
    if (!container) return;

    const rowId = `evlink_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`;
    const div = document.createElement('div');
    div.className = 'flex items-center gap-2 kpi-ev-link-row';
    div.id = rowId;
    div.innerHTML = `
        <input type="text" data-ev-link-key="${fieldKey}" value="${val}" placeholder="Tautan bukti tambahan..." class="kpi-ev-link-input w-full p-2 bg-white border border-slate-200 rounded-xl text-xs font-medium focus:outline-none focus:border-jci-blue">
        <button type="button" onclick="document.getElementById('${rowId}').remove()" class="p-2 text-rose-500 hover:bg-rose-50 rounded-lg text-xs cursor-pointer"><i class="fa-solid fa-trash-can"></i></button>
    `;
    container.appendChild(div);
}
window.addKpiEvidenceLinkRow = addKpiEvidenceLinkRow;

/**
 * Upload Banyak File Bukti ke Server (/kpi/upload-evidence)
 */
export async function handleKpiMultiEvidenceUpload(inputEl, fieldKey) {
    if (!inputEl.files || inputEl.files.length === 0) return;

    const formData = new FormData();
    for (let i = 0; i < inputEl.files.length; i++) {
        formData.append('files', inputEl.files[i]);
    }

    const listEl = document.getElementById(`kpi_ev_files_list_${fieldKey}`);
    if (listEl) {
        listEl.insertAdjacentHTML('beforeend', `<div id="uploading_${fieldKey}" class="text-[11px] text-jci-blue font-bold"><i class="fa-solid fa-spinner fa-spin mr-1"></i> Mengunggah ${inputEl.files.length} berkas...</div>`);
    }

    try {
        const res = await fetchAPI('/kpi/upload-evidence', {
            method: 'POST',
            body: formData
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || "Gagal mengunggah berkas");

        if (!kpiEvidenceFilesMap[fieldKey]) kpiEvidenceFilesMap[fieldKey] = [];
        (data.urls || []).forEach(u => kpiEvidenceFilesMap[fieldKey].push(u));
        renderKpiEvidenceFilesList(fieldKey);
    } catch (err) {
        alert("Gagal upload file bukti: " + err.message);
    } finally {
        const loader = document.getElementById(`uploading_${fieldKey}`);
        if (loader) loader.remove();
        inputEl.value = '';
    }
}
window.handleKpiMultiEvidenceUpload = handleKpiMultiEvidenceUpload;

export function removeKpiEvidenceFile(fieldKey, idx) {
    if (Array.isArray(kpiEvidenceFilesMap[fieldKey])) {
        kpiEvidenceFilesMap[fieldKey].splice(idx, 1);
        renderKpiEvidenceFilesList(fieldKey);
    }
}
window.removeKpiEvidenceFile = removeKpiEvidenceFile;

function renderKpiEvidenceFilesList(fieldKey) {
    const listEl = document.getElementById(`kpi_ev_files_list_${fieldKey}`);
    if (!listEl) return;

    const files = kpiEvidenceFilesMap[fieldKey] || [];
    listEl.innerHTML = files.map((fUrl, idx) => {
        const fName = String(fUrl).split('/').pop().replace(/^\d+_/, '');
        return `
            <div class="flex items-center justify-between bg-emerald-50/80 border border-emerald-200 px-3 py-1.5 rounded-xl text-xs">
                <a href="${fUrl}" target="_blank" class="text-emerald-800 font-bold hover:underline truncate inline-flex items-center gap-1.5">
                    <i class="fa-solid fa-file-circle-check text-emerald-600"></i> ${idx + 1}. ${fName}
                </a>
                <button type="button" onclick="removeKpiEvidenceFile('${fieldKey}', ${idx})" class="text-rose-500 hover:text-rose-700 p-1 cursor-pointer" title="Hapus Berkas">
                    <i class="fa-solid fa-trash-can"></i>
                </button>
            </div>
        `;
    }).join('');
}

/**
 * Tambah Baris Berpasangan (Paired List: Text + Select Sebaris)
 */
export function addKpiPairedRow(subKey, textVal = '', selectedOpt = '') {
    const container = document.getElementById(`paired_list_container_${subKey}`);
    if (!container) return;

    const options = subInputOptionsRegistry[subKey] || [];
    const rowId = `prow_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`;
    const div = document.createElement('div');
    div.className = 'flex flex-col sm:flex-row items-stretch sm:items-center gap-2 paired-list-row mt-1.5';
    div.id = rowId;
    div.innerHTML = `
        <input type="text" value="${textVal}" placeholder="Isian tambahan..." oninput="calculateEstimatedKpiScore()" class="paired-row-text sm:w-3/5 p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-medium text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none">
        <select onchange="calculateEstimatedKpiScore()" class="paired-row-select sm:w-2/5 p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-700 text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none">
            ${buildOptionsHtml(options, selectedOpt)}
        </select>
        <button type="button" onclick="removeKpiDynamicRow('${rowId}')" class="p-2.5 text-rose-500 hover:text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-xl text-xs shrink-0 cursor-pointer" title="Hapus Baris">
            <i class="fa-solid fa-trash-can"></i>
        </button>
    `;
    container.appendChild(div);
    calculateEstimatedKpiScore();
}
window.addKpiPairedRow = addKpiPairedRow;

export function handleKpiInlineFileUpload(fileInput, subKey) {
    const file = fileInput.files && fileInput.files[0];
    if (!file) return;

    const formData = new FormData();
    formData.append('files', file);

    fetchAPI('/kpi/upload-evidence', { method: 'POST', body: formData })
        .then(r => r.json())
        .then(data => {
            const url = (data.urls && data.urls[0]) ? data.urls[0] : '';
            const hiddenInput = document.getElementById(`kpi_${subKey}`);
            const previewEl = document.getElementById(`kpi_file_preview_${subKey}`);
            if (hiddenInput) hiddenInput.value = url;
            if (previewEl && url) {
                previewEl.innerHTML = `<a href="${url}" target="_blank" class="text-emerald-700 font-bold hover:underline"><i class="fa-solid fa-circle-check"></i> ${file.name} terupload</a>`;
            }
            calculateEstimatedKpiScore();
        })
        .catch(err => alert("Gagal upload: " + err.message));
}
window.handleKpiInlineFileUpload = handleKpiInlineFileUpload;

export function addKpiDynamicRow(subKey, val = '') {
    const container = document.getElementById(`dyn_list_container_${subKey}`);
    if (!container) return;

    const rowId = `row_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`;
    const rowDiv = document.createElement('div');
    rowDiv.className = 'flex items-center gap-2 dyn-list-row mt-1.5';
    rowDiv.id = rowId;
    rowDiv.innerHTML = `
        <input type="text" name="${subKey}[]" data-parent-key="${subKey}" value="${val}" oninput="calculateEstimatedKpiScore()" placeholder="Isian tambahan..." class="kpi-dynamic-list-item w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-medium text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none">
        <button type="button" onclick="removeKpiDynamicRow('${rowId}')" class="p-2.5 text-rose-500 hover:text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-xl text-xs shrink-0 cursor-pointer" title="Hapus Baris">
            <i class="fa-solid fa-trash-can"></i>
        </button>
    `;
    container.appendChild(rowDiv);
    calculateEstimatedKpiScore();
}

export function removeKpiDynamicRow(rowId) {
    const el = document.getElementById(rowId);
    if (el) el.remove();
    calculateEstimatedKpiScore();
}

window.addKpiDynamicRow = addKpiDynamicRow;
window.removeKpiDynamicRow = removeKpiDynamicRow;

export function switchDynamicKpiTab(targetIdx) {
    const idx = parseInt(targetIdx, 10);
    document.querySelectorAll('.dynamic-kpi-tab-content').forEach(el => el.classList.add('hidden'));
    
    document.querySelectorAll('.dynamic-kpi-tab-btn').forEach((btn, bIdx) => {
        if (bIdx === idx) {
            btn.className = "dynamic-kpi-tab-btn px-3.5 py-2 font-bold text-xs rounded-xl transition whitespace-nowrap cursor-pointer bg-emerald-600 text-white shadow-xs";
        } else {
            btn.className = "dynamic-kpi-tab-btn px-3.5 py-2 font-bold text-xs rounded-xl transition whitespace-nowrap cursor-pointer bg-slate-100 text-slate-600 hover:bg-slate-200";
        }
    });

    const targetContent = document.getElementById(`kpi-dyn-content-${idx}`);
    const mobileSelect = document.getElementById('mobileKpiTabSelect');

    if (targetContent) targetContent.classList.remove('hidden');
    if (mobileSelect) mobileSelect.value = idx;
}
window.switchDynamicKpiTab = switchDynamicKpiTab;

function attachDynamicKpiCalculations() {
    document.querySelectorAll('.kpi-dynamic-input').forEach(input => {
        input.addEventListener('change', calculateEstimatedKpiScore);
        input.addEventListener('keyup', calculateEstimatedKpiScore);
    });
}

export function collectKpiFormData() {
    const formData = {};
    
    // 1. Input biasa & select
    document.querySelectorAll('.kpi-dynamic-input').forEach(input => {
        const key = input.getAttribute('data-key') || input.name || input.id.replace('kpi_', '');
        if (key) formData[key] = input.value || '';
    });

    // 2. Checkbox
    document.querySelectorAll('.kpi-dynamic-checkbox').forEach(cb => {
        const key = cb.getAttribute('data-key') || cb.name;
        if (key) formData[key] = cb.checked ? 'Sudah / Ya' : '';
    });

    // 3. Dynamic list[] biasa
    const dynamicLists = {};
    document.querySelectorAll('.kpi-dynamic-list-item').forEach(input => {
        const parentKey = input.getAttribute('data-parent-key');
        if (parentKey) {
            if (!dynamicLists[parentKey]) dynamicLists[parentKey] = [];
            if (input.value.trim()) {
                dynamicLists[parentKey].push(input.value.trim());
            }
        }
    });
    Object.keys(dynamicLists).forEach(pk => { formData[pk] = dynamicLists[pk]; });

    // 4. Paired List (Text + Select per baris)
    document.querySelectorAll('[data-paired-key]').forEach(container => {
        const subKey = container.getAttribute('data-paired-key');
        const rows = [];
        container.querySelectorAll('.paired-list-row').forEach(r => {
            const t = r.querySelector('.paired-row-text')?.value.trim() || '';
            const o = r.querySelector('.paired-row-select')?.value || '';
            if (t || o) rows.push({ text: t, option: o });
        });
        formData[subKey] = rows;
    });

    // 5. Paired Single (1 Text + Select sebaris)
    document.querySelectorAll('[data-paired-single-key]').forEach(container => {
        const subKey = container.getAttribute('data-paired-single-key');
        const t = container.querySelector('.paired-single-text')?.value.trim() || '';
        const o = container.querySelector('.paired-single-select')?.value || '';
        formData[subKey] = { text: t, option: o };
    });

    // 6. Multiple Evidence Links & Multiple Evidence Files
    const evLinksMap = {};
    document.querySelectorAll('.kpi-ev-link-input').forEach(input => {
        const fKey = input.getAttribute('data-ev-link-key');
        if (fKey) {
            if (!evLinksMap[fKey]) evLinksMap[fKey] = [];
            if (input.value.trim()) evLinksMap[fKey].push(input.value.trim());
        }
    });
    Object.keys(evLinksMap).forEach(fKey => {
        formData[`${fKey}_evidence`] = evLinksMap[fKey];
    });
    Object.keys(kpiEvidenceFilesMap).forEach(fKey => {
        formData[`${fKey}_evidence_files`] = kpiEvidenceFilesMap[fKey] || [];
    });

    return formData;
}

export function calculateKpiScoresBreakdown() {
    let totalScore = 0;
    const sectionScores = {};
    const schemaToUse = activeKpiTemplateSchema || [];
    const currentData = collectKpiFormData();

    schemaToUse.forEach((tab, idx) => {
        let tabScore = 0;
        const secKey = `s${idx + 1}`;
        const customId = tab.id || secKey;

        (tab.fields || []).forEach(field => {
            const key = field.key || field.id;
            const maxPts = field.max_score ?? 25;
            const scoringMode = field.scoring_mode || 'sum';
            const subInputs = (Array.isArray(field.sub_inputs) && field.sub_inputs.length > 0)
                ? field.sub_inputs
                : [{ id: 'part_1', type: field.type || 'text', options: field.options || [], score_per_item: field.score_per_item || 0, checkbox_score: maxPts }];

            let fieldEarned = 0;
            let selectMultiplierScore = null;
            let dynamicListCount = 0;

            subInputs.forEach((si, sIdx) => {
                const subKey = subInputs.length === 1 ? key : `${key}__${si.id || `part_${sIdx + 1}`}`;
                const val = currentData[subKey];

                if (si.type === 'select' && Array.isArray(si.options) && val) {
                    const opt = si.options.find(o => String(o.label || o.value || o) === String(val));
                    const s = opt ? parseInt(opt.score ?? 0, 10) : 0;
                    if (selectMultiplierScore === null) selectMultiplierScore = s;
                    fieldEarned += s;
                } else if (si.type === 'paired_list' && Array.isArray(val)) {
                    val.forEach(item => {
                        if (item && (item.text || item.option)) {
                            const opt = (si.options || []).find(o => String(o.label) === String(item.option));
                            if (opt) fieldEarned += parseInt(opt.score ?? 0, 10);
                        }
                    });
                } else if (si.type === 'paired_text_select' && val && typeof val === 'object') {
                    if (val.text || val.option) {
                        const opt = (si.options || []).find(o => String(o.label) === String(val.option));
                        if (opt) fieldEarned += parseInt(opt.score ?? 0, 10);
                    }
                } else if (si.type === 'dynamic_list') {
                    const arr = Array.isArray(val) ? val.filter(Boolean) : [];
                    dynamicListCount += arr.length;
                    const perRow = parseInt(si.score_per_item || 0, 10);
                    fieldEarned += (arr.length * perRow);
                } else if (si.type === 'checkbox') {
                    if (val === 'Sudah / Ya' || val === true) {
                        fieldEarned += parseInt(si.checkbox_score || 0, 10);
                    }
                } else if (si.type === 'file') {
                    if (val) fieldEarned += parseInt(si.file_score || 0, 10);
                } else if (si.type === 'number' && val) {
                    const num = parseInt(val || 0, 10);
                    if (!isNaN(num)) fieldEarned += num;
                }
            });

            // FITUR 2: Jika mode perkalian (Select × Jumlah Baris Dynamic List)
            if (scoringMode === 'multiply_select_list' && selectMultiplierScore !== null) {
                fieldEarned = selectMultiplierScore * dynamicListCount;
            }

            const finalFieldScore = Math.min(fieldEarned, maxPts);
            const badgeItemEl = document.getElementById(`kpi_item_earned_${key}`);
            if (badgeItemEl) badgeItemEl.textContent = `${finalFieldScore} pts`;

            tabScore += finalFieldScore;
        });

        sectionScores[secKey] = tabScore;
        sectionScores[customId] = tabScore;
        totalScore += tabScore;
    });

    return { totalScore, sectionScores };
}

export function calculateEstimatedKpiScore() {
    const { totalScore } = calculateKpiScoresBreakdown();
    const totalEl = document.getElementById('kpiScoreTotal');
    if (totalEl) totalEl.textContent = `${totalScore} pts`;
    return totalScore;
}
window.calculateEstimatedKpiScore = calculateEstimatedKpiScore;

async function submitKpiPayload(statusStr) {
    const chapterName = window.state?.currentChapter || localStorage.getItem('currentChapter') || 'Jakarta';
    const formData = collectKpiFormData();
    const { totalScore, sectionScores } = calculateKpiScoresBreakdown();

    formData._section_scores = sectionScores;

    const payload = {
        chapter_name: chapterName,
        year: 2026,
        status: statusStr,
        self_score: totalScore,
        evaluator_score: totalScore,
        form_data: formData,
        membership_data: formData
    };

    try {
        const res = await fetchAPI('/kpi/submit', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        if (res && res.ok) {
            alert(statusStr === 'Draft' ? "Draft KPI berhasil disimpan!" : "Formulir KPI Self-Assessment berhasil dikirim!");
            await loadExistingKpiSubmission();
        } else {
            const err = await res.json();
            alert("Gagal menyimpan KPI: " + (err.detail || err.message || "Unknown error"));
        }
    } catch (err) {
        alert("Error menyimpan KPI: " + err.message);
    }
}

export async function handleSaveDraftKpi(e) {
    if (e) e.preventDefault();
    await submitKpiPayload('Draft');
}

export async function handleSubmitKpiForm(e) {
    if (e) e.preventDefault();
    await submitKpiPayload('Submitted');
}

export async function loadExistingKpiSubmission() {
    try {
        const chapterName = window.state?.currentChapter || localStorage.getItem('currentChapter') || 'Jakarta';
        const res = await fetchAPI(`/kpi/my-submission?chapter_name=${encodeURIComponent(chapterName)}`);
        if (!res || !res.ok) return;

        const sub = await res.json();
        if (!sub) return;

        let formData = sub.form_data || sub.membership_data || {};
        if (typeof formData === 'string') {
            try { formData = JSON.parse(formData); } catch (e) { formData = {}; }
        }

        Object.keys(formData).forEach(key => {
            const val = formData[key];

            // Restore Multiple Evidence Files
            if (key.endsWith('_evidence_files') && Array.isArray(val)) {
                const baseKey = key.replace('_evidence_files', '');
                kpiEvidenceFilesMap[baseKey] = val;
                renderKpiEvidenceFilesList(baseKey);
                return;
            }

            // Restore Multiple Evidence Links
            if (key.endsWith('_evidence')) {
                const baseKey = key.replace('_evidence', '');
                const container = document.getElementById(`kpi_ev_links_container_${baseKey}`);
                if (container) {
                    const links = Array.isArray(val) ? val : (val ? [val] : []);
                    const firstInput = container.querySelector('.kpi-ev-link-input');
                    links.forEach((lVal, i) => {
                        if (i === 0 && firstInput) firstInput.value = lVal;
                        else if (i > 0) addKpiEvidenceLinkRow(baseKey, lVal);
                    });
                    return;
                }
            }

            // Restore Paired List (Text + Select per baris)
            const pairedContainer = document.getElementById(`paired_list_container_${key}`);
            if (pairedContainer && Array.isArray(val)) {
                const rows = pairedContainer.querySelectorAll('.paired-list-row');
                val.forEach((item, i) => {
                    if (rows[i]) {
                        const tEl = rows[i].querySelector('.paired-row-text');
                        const sEl = rows[i].querySelector('.paired-row-select');
                        if (tEl) tEl.value = item.text || '';
                        if (sEl) sEl.value = item.option || '';
                    } else {
                        addKpiPairedRow(key, item.text || '', item.option || '');
                    }
                });
                return;
            }

            // Restore Paired Single (Text + Select 1 baris)
            const pairedSingle = document.getElementById(`paired_single_${key}`);
            if (pairedSingle && val && typeof val === 'object') {
                const tEl = pairedSingle.querySelector('.paired-single-text');
                const sEl = pairedSingle.querySelector('.paired-single-select');
                if (tEl) tEl.value = val.text || '';
                if (sEl) sEl.value = val.option || '';
                return;
            }

            // Restore Dynamic List biasa
            if (Array.isArray(val)) {
                const container = document.getElementById(`dyn_list_container_${key}`);
                if (container && val.length > 0) {
                    const rows = container.querySelectorAll('.dyn-list-row');
                    val.forEach((itemVal, i) => {
                        if (rows[i]) {
                            const inputEl = rows[i].querySelector('input');
                            if (inputEl) inputEl.value = itemVal;
                        } else {
                            addKpiDynamicRow(key, itemVal);
                        }
                    });
                }
            } else {
                const input = document.getElementById(`kpi_${key}`) || document.querySelector(`[name="${key}"]`);
                if (input && val !== undefined && val !== null) {
                    if (input.type === 'checkbox') {
                        input.checked = (val === 'Sudah / Ya' || val === true || val === 'true');
                    } else {
                        input.value = val;
                        const previewEl = document.getElementById(`kpi_file_preview_${key}`);
                        if (previewEl && val) {
                            previewEl.innerHTML = `<a href="${val}" target="_blank" class="text-emerald-700 font-bold hover:underline"><i class="fa-solid fa-file-circle-check"></i> Lampiran Tersimpan</a>`;
                        }
                    }
                }
            }
        });

        const totalEl = document.getElementById('kpiScoreTotal');
        const badgeEl = document.getElementById('kpiStatusBadge');

        if (badgeEl) badgeEl.textContent = `Status: ${sub.status || 'Draft'}`;
        calculateEstimatedKpiScore();
        if (totalEl && sub.status === 'OK / Approved') {
            totalEl.textContent = `${sub.evaluator_score || 0} pts`;
        }
    } catch (err) {
        console.warn("Belum ada data submission tersimpan:", err);
    }
}

window.renderDynamicKpiForm = renderDynamicKpiForm;
window.handleSaveDraftKpi = handleSaveDraftKpi;
window.handleSubmitKpiForm = handleSubmitKpiForm;