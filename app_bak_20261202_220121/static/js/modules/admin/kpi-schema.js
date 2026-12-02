import { fetchAPI } from '../api.js';
import { adminStore } from './store.js';
import { safeOpenModal, safeCloseModal } from './modal-utils.js';

export async function loadKpiSchema() {
    try {
        let res = await fetchAPI('/kpi/schema');
        if (!res || !res.ok) {
            res = await fetchAPI('/kpi/template');
        }
        if (res && res.ok) {
            const data = await res.json();
            adminStore.kpiSchema = Array.isArray(data) ? data : [];
        }
        renderKpiTemplateAdmin();
    } catch (err) {
        console.error("Gagal memuat skema KPI:", err);
    }
}

export const loadKpiTemplate = loadKpiSchema;

export function switchAdminKpiTemplateTab(idx) {
    adminStore.activeKpiTabIdx = parseInt(idx, 10);
    renderKpiTemplateAdmin();
}
window.switchAdminKpiTemplateTab = switchAdminKpiTemplateTab;

export async function moveKpiFieldOrder(tabId, fieldIndex, direction) {
    const tab = adminStore.kpiSchema.find(t => String(t.id) === String(tabId));
    if (!tab || !Array.isArray(tab.fields)) return;

    const targetIndex = fieldIndex + direction;
    if (targetIndex < 0 || targetIndex >= tab.fields.length) return;

    const temp = tab.fields[fieldIndex];
    tab.fields[fieldIndex] = tab.fields[targetIndex];
    tab.fields[targetIndex] = temp;

    renderKpiTemplateAdmin();
    await saveKpiSchemaToServer(true);
}
window.moveKpiFieldOrder = moveKpiFieldOrder;

export function renderKpiTemplateAdmin() {
    const container = document.getElementById('evaluatorKpiTemplateList');
    if (!container) return;

    const schema = adminStore.kpiSchema;

    if (!Array.isArray(schema) || schema.length === 0) {
        container.innerHTML = `
            <div class="p-8 text-center text-xs text-slate-400 bg-slate-50 rounded-xl border border-slate-200 space-y-3">
                <p>Belum ada Tab Sheet KPI yang dikonfigurasi.</p>
                <button type="button" onclick="openTabEditorModal()" class="px-4 py-2 bg-jci-blue text-white rounded-lg font-bold hover:bg-jci-navy transition cursor-pointer">
                    <i class="fa-solid fa-folder-plus mr-1"></i> Tambah Tab Sheet Pertama
                </button>
            </div>`;
        return;
    }

    if (adminStore.activeKpiTabIdx >= schema.length || adminStore.activeKpiTabIdx < 0) {
        adminStore.activeKpiTabIdx = 0;
    }

    const activeIdx = adminStore.activeKpiTabIdx;
    const activeTab = schema[activeIdx];
    const totalFields = (activeTab.fields || []).length;

    // Opsi Dropdown untuk Mobile & Tablet (< xl)
    const dropdownOptionsHtml = schema.map((t, idx) => {
        const count = (t.fields || []).length;
        const isSel = idx === activeIdx ? 'selected' : '';
        return `<option value="${idx}" ${isSel} class="text-slate-900 bg-white font-bold">${t.title || t.id} (${count} Kriteria)</option>`;
    }).join('');

    // Tombol Tab Mendatar untuk Desktop (xl ke atas)
    const tabButtonsHtml = schema.map((t, idx) => {
        const isActive = idx === activeIdx;
        const count = (t.fields || []).length;
        return `
            <button type="button" onclick="switchAdminKpiTemplateTab(${idx})"
                class="px-3.5 py-2 rounded-xl font-bold text-xs transition whitespace-nowrap flex items-center gap-2 cursor-pointer ${
                    isActive
                        ? 'bg-jci-blue text-white shadow-xs'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }">
                <span>${t.title || t.id}</span>
                <span class="px-1.5 py-0.5 text-[10px] rounded-full ${isActive ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-700'}">${count}</span>
            </button>
        `;
    }).join('');

    const fieldsHtml = (activeTab.fields || []).map((field, fIdx) => {
        const subInputs = (Array.isArray(field.sub_inputs) && field.sub_inputs.length > 0)
            ? field.sub_inputs
            : [{
                id: 'part_1',
                type: field.type || 'text',
                label: '',
                options: field.options || [],
                score_per_item: field.score_per_item || 0,
                checkbox_score: field.checkbox_score || field.max_score || 0,
                file_score: field.file_score || 0
            }];

        const badgesHtml = subInputs.map((si, i) => {
            let detail = (si.type || 'text').toUpperCase();
            if ((si.type === 'select' || si.type === 'paired_list' || si.type === 'paired_text_select') && Array.isArray(si.options)) {
                const labelType = si.type === 'paired_list'
                    ? 'DYNAMIC PAIRED LIST+SELECT'
                    : (si.type === 'paired_text_select' ? 'TEXT+SELECT SEBARIS' : 'SELECT');
                detail = `${labelType} (${si.options.map(o => `${o.label}: ${o.score}pt`).join(', ')})`;
            } else if (si.type === 'dynamic_list') {
                detail = `DYNAMIC LIST (+${si.score_per_item || 0} pts/baris)`;
            } else if (si.type === 'checkbox') {
                detail = `CHECKBOX (+${si.checkbox_score || 0} pts)`;
            } else if (si.type === 'file') {
                detail = `UPLOAD FILE/FOTO (+${si.file_score || 0} pts)`;
            }
            return `<span class="bg-blue-50 text-jci-blue px-2 py-0.5 rounded-md text-[10px] font-bold border border-blue-200">#${i + 1} ${si.label ? si.label + ': ' : ''}${detail}</span>`;
        }).join(' ');

        const modeBadge = field.scoring_mode === 'multiply_select_list'
            ? `<span class="bg-amber-50 text-amber-800 px-2 py-0.5 rounded-md text-[10px] font-extrabold border border-amber-200"><i class="fa-solid fa-xmark mr-1"></i>Mode Kali (Select × List)</span>`
            : '';

        const evBadge = field.require_evidence
            ? `<span class="bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded-md text-[10px] font-bold border border-emerald-200"><i class="fa-solid fa-cloud-arrow-up mr-1"></i>Multi-Upload & Link Bukti Aktif</span>`
            : '';

        return `
            <div class="bg-slate-50 p-3.5 border border-slate-200 rounded-xl hover:bg-white transition flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div class="space-y-1.5">
                    <div class="flex flex-wrap items-center gap-2">
                        <span class="text-[10px] font-extrabold bg-slate-800 text-white px-2 py-0.5 rounded">#${fIdx + 1}</span>
                        <span class="text-[10px] font-mono font-bold bg-slate-200 text-slate-700 px-2 py-0.5 rounded">${field.key}</span>
                        <h5 class="text-xs font-bold text-slate-800">${field.label}</h5>
                        <span class="text-[10px] bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-md font-extrabold">Max: ${field.max_score || 0} pts</span>
                    </div>
                    ${field.description ? `<p class="text-xs text-slate-500">${field.description}</p>` : ''}
                    <div class="pt-0.5 flex flex-wrap gap-1.5">${badgesHtml} ${modeBadge} ${evBadge}</div>
                </div>
                <div class="flex items-center space-x-1.5 shrink-0">
                    <button type="button" onclick="moveKpiFieldOrder('${activeTab.id}', ${fIdx}, -1)" ${fIdx === 0 ? 'disabled' : ''}
                        class="p-1.5 rounded-lg border ${fIdx === 0 ? 'bg-slate-100 text-slate-300 border-slate-200 cursor-not-allowed' : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100 cursor-pointer'}" title="Geser ke Atas">
                        <i class="fa-solid fa-arrow-up text-xs"></i>
                    </button>
                    <button type="button" onclick="moveKpiFieldOrder('${activeTab.id}', ${fIdx}, 1)" ${fIdx === totalFields - 1 ? 'disabled' : ''}
                        class="p-1.5 rounded-lg border ${fIdx === totalFields - 1 ? 'bg-slate-100 text-slate-300 border-slate-200 cursor-not-allowed' : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100 cursor-pointer'}" title="Geser ke Bawah">
                        <i class="fa-solid fa-arrow-down text-xs"></i>
                    </button>
                    <button type="button" onclick="openEditKpiFieldModal('${activeTab.id}', '${field.key}')" class="px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-jci-blue rounded-lg font-bold text-xs transition cursor-pointer">
                        <i class="fa-solid fa-pen-to-square mr-1"></i> Edit
                    </button>
                    <button type="button" onclick="handleDeleteKpiField('${activeTab.id}', '${field.key}')" class="p-1.5 text-rose-500 hover:text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-lg transition cursor-pointer" title="Hapus Field">
                        <i class="fa-solid fa-trash-can"></i>
                    </button>
                </div>
            </div>
        `;
    }).join('');

    container.innerHTML = `
          <div class="flex flex-col xl:flex-row xl:items-center justify-between gap-3 pb-3 border-b border-slate-200">
              <!-- Dropdown Modern & Menonjol khusus untuk Mobile & Tablet (< xl) -->
              <div class="block xl:hidden w-full">
                  <div class="bg-gradient-to-r from-slate-900 to-jci-navy p-3.5 rounded-2xl shadow-md border border-white/10 space-y-1.5">
                      <label class="block font-extrabold text-jci-cyan uppercase tracking-wider text-[10px] flex items-center gap-1.5">
                          <i class="fa-solid fa-compass-drafting"></i> Pilih Tab Sheet KPI
                      </label>
                      <div class="relative">
                          <select onchange="switchAdminKpiTemplateTab(this.value)" class="w-full p-3 bg-white text-slate-900 border-2 border-jci-cyan/60 rounded-xl font-extrabold text-xs focus:ring-4 focus:ring-jci-cyan/30 focus:outline-none appearance-none cursor-pointer shadow-inner">
                              ${dropdownOptionsHtml}
                          </select>
                          <div class="absolute inset-y-0 right-0 flex items-center px-3 pointer-events-none text-jci-blue">
                              <i class="fa-solid fa-chevron-down text-xs font-black"></i>
                          </div>
                      </div>
                  </div>
              </div>

              <!-- Tombol Tab Berkelompok Rapi untuk Desktop (xl ke atas) - Tanpa Scrollbar Mendatar -->
              <div class="hidden xl:flex flex-wrap items-center gap-2 w-full">
                  ${tabButtonsHtml}
                  <button type="button" onclick="openTabEditorModal()" class="px-3.5 py-2 bg-slate-800 hover:bg-slate-900 text-white rounded-xl font-bold text-xs transition cursor-pointer inline-flex items-center justify-center gap-1.5 shadow-xs">
                      <i class="fa-solid fa-folder-plus"></i> + Tab Baru
                  </button>
              </div>
          </div>

          <div class="space-y-3 border border-slate-200 rounded-2xl p-4 bg-white shadow-2xs mt-3">
              <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                  <div class="flex items-center space-x-2">
                      <span class="w-3 h-3 rounded-full bg-jci-blue"></span>
                      <h4 class="font-extrabold text-sm text-slate-800">${activeTab.title || activeTab.id}</h4>
                      <span class="text-[10px] bg-slate-100 text-slate-600 font-bold px-2.5 py-0.5 rounded-full">${totalFields} Kriteria</span>
                  </div>
                  <div class="flex items-center space-x-2">
                      <button type="button" onclick="openAddKpiFieldModal('${activeTab.id}')" class="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-xs transition cursor-pointer shadow-2xs">
                          <i class="fa-solid fa-plus mr-1"></i> Tambah Kriteria di Tab Ini
                      </button>
                      <button type="button" onclick="openTabEditorModal('${activeTab.id}')" class="px-2.5 py-1.5 text-jci-blue bg-blue-50 hover:bg-blue-100 rounded-xl font-bold text-xs transition cursor-pointer">
                          <i class="fa-solid fa-pen-to-square"></i> Edit Tab
                      </button>
                      <button type="button" onclick="handleDeleteTab('${activeTab.id}')" class="p-1.5 text-rose-500 hover:text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-xl transition cursor-pointer">
                          <i class="fa-solid fa-trash-can"></i>
                      </button>
                  </div>
              </div>
              <div class="space-y-2.5 pt-1">
                  ${fieldsHtml || '<div class="text-xs text-slate-400 italic p-6 text-center bg-slate-50 rounded-xl">Belum ada kriteria pada tab ini. Klik "+ Tambah Kriteria di Tab Ini".</div>'}
              </div>
          </div>
      `;
}

// ==========================================
// TAB SHEET CRUD
// ==========================================
export function openTabEditorModal(tabId = null) {
    if (tabId) {
        const tab = adminStore.kpiSchema.find(t => String(t.id) === String(tabId));
        if (!tab) return;
        if (document.getElementById('tabModalTitle')) document.getElementById('tabModalTitle').textContent = `Edit Tab Sheet: ${tab.title || tab.id}`;
        if (document.getElementById('mTabOldId')) document.getElementById('mTabOldId').value = tab.id;
        if (document.getElementById('mTabId')) document.getElementById('mTabId').value = tab.id;
        if (document.getElementById('mTabTitle')) document.getElementById('mTabTitle').value = tab.title || tab.id;
        if (document.getElementById('mTabOrder')) document.getElementById('mTabOrder').value = tab.order || 1;
    } else {
        if (document.getElementById('tabModalTitle')) document.getElementById('tabModalTitle').textContent = 'Tambah Tab Sheet Baru';
        if (document.getElementById('mTabOldId')) document.getElementById('mTabOldId').value = '';
        if (document.getElementById('mTabId')) document.getElementById('mTabId').value = `tab_${Date.now()}`;
        if (document.getElementById('mTabTitle')) document.getElementById('mTabTitle').value = '';
        if (document.getElementById('mTabOrder')) document.getElementById('mTabOrder').value = adminStore.kpiSchema.length + 1;
    }
    safeOpenModal('tabEditorModal');
}
window.openTabEditorModal = openTabEditorModal;

export function closeTabEditorModal() {
    safeCloseModal('tabEditorModal');
}
window.closeTabEditorModal = closeTabEditorModal;

export async function handleSaveTabSubmit(e) {
    if (e) e.preventDefault();
    const oldId = document.getElementById('mTabOldId') ? document.getElementById('mTabOldId').value : '';
    const tabId = document.getElementById('mTabId') ? document.getElementById('mTabId').value.trim() : `tab_${Date.now()}`;
    const title = document.getElementById('mTabTitle') ? document.getElementById('mTabTitle').value.trim() : 'Tab Baru';
    const order = parseInt((document.getElementById('mTabOrder') ? document.getElementById('mTabOrder').value : 1) || 1, 10);

    if (oldId) {
        const tab = adminStore.kpiSchema.find(t => String(t.id) === String(oldId));
        if (tab) {
            tab.id = tabId;
            tab.title = title;
            tab.order = order;
        }
    } else {
        adminStore.kpiSchema.push({ id: tabId, title: title, order: order, fields: [] });
        adminStore.activeKpiTabIdx = adminStore.kpiSchema.length - 1;
    }

    await saveKpiSchemaToServer();
    closeTabEditorModal();
}
window.handleSaveTabSubmit = handleSaveTabSubmit;

export async function handleDeleteTab(tabId) {
    if (!confirm(`Hapus seluruh Tab Sheet [${tabId}] beserta seluruh kriterianya?`)) return;
    adminStore.kpiSchema = adminStore.kpiSchema.filter(t => String(t.id) !== String(tabId));
    adminStore.activeKpiTabIdx = 0;
    await saveKpiSchemaToServer();
}
window.handleDeleteTab = handleDeleteTab;

// ==========================================
// MULTI-INPUT SUB-COMPONENT BUILDER
// ==========================================
export function toggleOptionScoringSection() {
    const type = document.getElementById('mFieldType') ? document.getElementById('mFieldType').value : '';
    const section = document.getElementById('optionsSection');
    if (section) {
        if (type === 'select') section.classList.remove('hidden');
        else section.classList.add('hidden');
    }
}
window.toggleOptionScoringSection = toggleOptionScoringSection;

export function addOptionRow(label = '', score = 0) {
    const list = document.getElementById('optionsList');
    if (!list) return;

    const rowId = `opt_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const div = document.createElement('div');
    div.className = 'flex items-center space-x-2 bg-slate-50 p-2 rounded-lg border border-slate-200';
    div.id = rowId;
    div.innerHTML = `
        <input type="text" placeholder="Label Opsi Pilihan" value="${label}" class="opt-label w-2/3 bg-white border border-slate-200 rounded px-2.5 py-1 text-xs font-medium text-slate-800">
        <input type="number" placeholder="Pts" value="${score}" class="opt-score w-1/3 bg-white border border-slate-200 rounded px-2 py-1 text-xs font-bold text-emerald-700">
        <button type="button" onclick="document.getElementById('${rowId}').remove()" class="text-rose-500 hover:text-rose-700 p-1 cursor-pointer"><i class="fa-solid fa-trash-can"></i></button>
    `;
    list.appendChild(div);
}
window.addOptionRow = addOptionRow;

export function addSubInputConfigRow(data = {}) {
    const list = document.getElementById('subInputsConfigList');
    if (!list) return;

    const rowUid = `subin_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const type = data.type || 'select';
    const subLabel = data.label || '';
    const scorePerItem = data.score_per_item ?? 5;
    const checkboxScore = data.checkbox_score ?? 10;
    const fileScore = data.file_score ?? 0;

    const usesOptions = (type === 'select' || type === 'paired_list' || type === 'paired_text_select');

    const div = document.createElement('div');
    div.className = 'sub-input-config-card p-3.5 bg-slate-50 rounded-2xl border border-slate-200 space-y-3 relative';
    div.id = rowUid;

    div.innerHTML = `
        <div class="flex items-center justify-between border-b border-slate-200/80 pb-2">
            <span class="font-extrabold text-[11px] text-jci-blue uppercase tracking-wider">Komponen Input</span>
            <button type="button" onclick="removeSubInputConfigRow('${rowUid}')" class="text-rose-500 hover:text-rose-700 bg-rose-50 hover:bg-rose-100 px-2 py-1 rounded-lg text-[10px] font-bold transition cursor-pointer">
                <i class="fa-solid fa-trash-can mr-1"></i> Hapus Komponen
            </button>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            <div>
                <label class="block font-bold text-[11px] text-slate-600 mb-1">Tipe Komponen Input *</label>
                <select onchange="handleSubInputTypeChange('${rowUid}', this.value)" class="sub-in-type w-full p-2 bg-white border border-slate-200 rounded-xl font-bold text-slate-800 text-xs">
                    <option value="select" ${type === 'select' ? 'selected' : ''}>Dropdown / Select (Opsi & Poin)</option>
                    <option value="paired_list" ${type === 'paired_list' ? 'selected' : ''}>Dynamic List + Select Sebaris</option>
                    <option value="paired_text_select" ${type === 'paired_text_select' ? 'selected' : ''}>Input Teks + Select Sebaris</option>
                    <option value="dynamic_list" ${type === 'dynamic_list' ? 'selected' : ''}>Dynamic List Biasa</option>
                    <option value="checkbox" ${type === 'checkbox' ? 'selected' : ''}>Checkbox / Ceklis</option>
                    <option value="number" ${type === 'number' ? 'selected' : ''}>Input Angka / Counter</option>
                    <option value="text" ${type === 'text' ? 'selected' : ''}>Jawaban Singkat (Text)</option>
                    <option value="textarea" ${type === 'textarea' ? 'selected' : ''}>Jawaban Panjang (Textarea)</option>
                    <option value="file" ${type === 'file' ? 'selected' : ''}>Upload File / Foto Dokumentasi</option>
                </select>
            </div>
            <div>
                <label class="block font-bold text-[11px] text-slate-600 mb-1">Sub-Label / Placeholder Input (Opsional)</label>
                <input type="text" value="${subLabel}" placeholder="Misal: Nama Kegiatan / Keterangan" class="sub-in-label w-full p-2 bg-white border border-slate-200 rounded-xl font-medium text-slate-800 text-xs">
            </div>
        </div>

        <div class="cfg-panel-select space-y-2 ${usesOptions ? '' : 'hidden'}">
            <div class="flex items-center justify-between">
                <label class="font-bold text-[11px] text-slate-700">Daftar Pilihan Opsi Select & Skor:</label>
                <button type="button" onclick="addSubOptionRow('${rowUid}')" class="px-2.5 py-1 bg-blue-100 text-jci-blue hover:bg-blue-200 rounded-lg font-bold text-[10px] transition cursor-pointer">
                    <i class="fa-solid fa-plus"></i> Tambah Opsi
                </button>
            </div>
            <div class="sub-options-list space-y-1.5"></div>
        </div>

        <div class="cfg-panel-dynamic_list ${type === 'dynamic_list' ? '' : 'hidden'}">
            <label class="block font-bold text-[11px] text-emerald-800 mb-1">Poin per Baris yang Diisi (Pts / Item):</label>
            <div class="flex items-center gap-2">
                <input type="number" value="${scorePerItem}" class="sub-in-score-per-item w-32 p-2 bg-white border border-emerald-300 rounded-xl font-extrabold text-emerald-700 text-xs">
                <span class="text-[11px] text-slate-500">poin per baris.</span>
            </div>
        </div>

        <div class="cfg-panel-checkbox ${type === 'checkbox' ? '' : 'hidden'}">
            <label class="block font-bold text-[11px] text-emerald-800 mb-1">Poin Saat Ceklis Dicentang (Pts):</label>
            <input type="number" value="${checkboxScore}" class="sub-in-checkbox-score w-32 p-2 bg-white border border-emerald-300 rounded-xl font-extrabold text-emerald-700 text-xs">
        </div>

        <div class="cfg-panel-file ${type === 'file' ? '' : 'hidden'}">
            <label class="block font-bold text-[11px] text-emerald-800 mb-1">Bonus Poin Saat File/Foto Diupload (Pts):</label>
            <input type="number" value="${fileScore}" class="sub-in-file-score w-32 p-2 bg-white border border-emerald-300 rounded-xl font-extrabold text-emerald-700 text-xs">
        </div>
    `;

    list.appendChild(div);

    if (Array.isArray(data.options) && data.options.length > 0) {
        data.options.forEach(opt => addSubOptionRow(rowUid, opt.label, opt.score));
    } else if (usesOptions) {
        addSubOptionRow(rowUid, '', 0);
    }
}
window.addSubInputConfigRow = addSubInputConfigRow;

export function removeSubInputConfigRow(rowUid) {
    const cards = document.querySelectorAll('.sub-input-config-card');
    if (cards.length <= 1) {
        return alert("Minimal harus ada 1 komponen input dalam kriteria ini!");
    }
    const el = document.getElementById(rowUid);
    if (el) el.remove();
}
window.removeSubInputConfigRow = removeSubInputConfigRow;

export function handleSubInputTypeChange(rowUid, newType) {
    const card = document.getElementById(rowUid);
    if (!card) return;
    const usesOptions = (newType === 'select' || newType === 'paired_list' || newType === 'paired_text_select');

    const selectPanel = card.querySelector('.cfg-panel-select');
    if (selectPanel) {
        if (usesOptions) {
            selectPanel.classList.remove('hidden');
            const optList = card.querySelector('.sub-options-list');
            if (optList && optList.children.length === 0) addSubOptionRow(rowUid, '', 0);
        } else {
            selectPanel.classList.add('hidden');
        }
    }

    ['dynamic_list', 'checkbox', 'file'].forEach(t => {
        const panel = card.querySelector(`.cfg-panel-${t}`);
        if (panel) {
            if (t === newType) panel.classList.remove('hidden');
            else panel.classList.add('hidden');
        }
    });
}
window.handleSubInputTypeChange = handleSubInputTypeChange;

export function addSubOptionRow(rowUid, label = '', score = 0) {
    const card = document.getElementById(rowUid);
    if (!card) return;
    const optList = card.querySelector('.sub-options-list');
    if (!optList) return;

    const optId = `opt_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const row = document.createElement('div');
    row.className = 'flex items-center space-x-2';
    row.id = optId;
    row.innerHTML = `
        <input type="text" placeholder="Label Opsi Pilihan" value="${label}" class="opt-label w-2/3 bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-800">
        <input type="number" placeholder="Pts" value="${score}" class="opt-score w-1/3 bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-bold text-emerald-700">
        <button type="button" onclick="document.getElementById('${optId}').remove()" class="text-rose-500 hover:text-rose-700 p-1 cursor-pointer"><i class="fa-solid fa-trash-can"></i></button>
    `;
    optList.appendChild(row);
}
window.addSubOptionRow = addSubOptionRow;

// ==========================================
// FIELD MODAL OPEN, SAVE & DELETE
// ==========================================
export function openAddKpiFieldModal(tabId) {
    const schema = adminStore.kpiSchema;
    const targetTab = tabId || (schema[adminStore.activeKpiTabIdx] ? schema[adminStore.activeKpiTabIdx].id : '');

    const tabIdEl = document.getElementById('editorTabId');
    if (tabIdEl) tabIdEl.value = targetTab;

    const oldKeyEl = document.getElementById('editorOldFieldKey');
    if (oldKeyEl) oldKeyEl.value = '';

    const keyEl = document.getElementById('mFieldKey') || document.getElementById('mKpiFieldKey');
    if (keyEl) {
        keyEl.value = `field_${Date.now()}`;
        keyEl.disabled = false;
    }

    const labelEl = document.getElementById('mFieldLabel') || document.getElementById('mKpiFieldLabel');
    if (labelEl) labelEl.value = '';

    const maxScoreEl = document.getElementById('mFieldMaxScore') || document.getElementById('mKpiFieldMaxPoints');
    if (maxScoreEl) maxScoreEl.value = '25';

    const scoringModeEl = document.getElementById('mFieldScoringMode');
    if (scoringModeEl) scoringModeEl.value = 'sum';

    const descEl = document.getElementById('mFieldDesc') || document.getElementById('mKpiFieldDesc');
    if (descEl) descEl.value = '';

    const reqEvEl = document.getElementById('mFieldRequireEvidence') || document.getElementById('mKpiFieldRequireEvidence');
    if (reqEvEl) reqEvEl.checked = false;

    const subList = document.getElementById('subInputsConfigList');
    if (subList) {
        subList.innerHTML = '';
        addSubInputConfigRow({ type: 'select', label: '' });
    }

    const targetModal = document.getElementById('fieldEditorModal') || document.getElementById('editKpiFieldModal');
    if (targetModal) safeOpenModal(targetModal.id);
}
window.openAddKpiFieldModal = openAddKpiFieldModal;

export function openEditKpiFieldModal(tabId, fieldKey) {
    let field = null;
    let targetTabId = tabId;

    if (tabId) {
        const tab = adminStore.kpiSchema.find(t => String(t.id) === String(tabId));
        if (tab) field = (tab.fields || []).find(f => String(f.key) === String(fieldKey));
    } else {
        for (const t of adminStore.kpiSchema) {
            const f = (t.fields || []).find(x => String(x.key) === String(fieldKey));
            if (f) {
                field = f;
                targetTabId = t.id;
                break;
            }
        }
    }

    if (!field) return alert("Field KPI tidak ditemukan!");

    const tabIdEl = document.getElementById('editorTabId');
    if (tabIdEl) tabIdEl.value = targetTabId || '';

    const oldKeyEl = document.getElementById('editorOldFieldKey');
    if (oldKeyEl) oldKeyEl.value = field.key;

    const keyEl = document.getElementById('mFieldKey') || document.getElementById('mKpiFieldKey');
    if (keyEl) {
        keyEl.value = field.key;
        keyEl.disabled = true;
    }

    const labelEl = document.getElementById('mFieldLabel') || document.getElementById('mKpiFieldLabel');
    if (labelEl) labelEl.value = field.label || '';

    const maxScoreEl = document.getElementById('mFieldMaxScore') || document.getElementById('mKpiFieldMaxPoints');
    if (maxScoreEl) maxScoreEl.value = field.max_score ?? field.max_points ?? 25;

    const scoringModeEl = document.getElementById('mFieldScoringMode');
    if (scoringModeEl) scoringModeEl.value = field.scoring_mode || 'sum';

    const descEl = document.getElementById('mFieldDesc') || document.getElementById('mKpiFieldDesc');
    if (descEl) descEl.value = field.description || '';

    const reqEvEl = document.getElementById('mFieldRequireEvidence') || document.getElementById('mKpiFieldRequireEvidence');
    if (reqEvEl) reqEvEl.checked = Boolean(field.require_evidence);

    const subList = document.getElementById('subInputsConfigList');
    if (subList) {
        subList.innerHTML = '';
        const existingSubs = (Array.isArray(field.sub_inputs) && field.sub_inputs.length > 0)
            ? field.sub_inputs
            : [{
                id: 'part_1',
                type: field.type || 'select',
                label: '',
                options: field.options || [],
                score_per_item: field.score_per_item ?? 5,
                checkbox_score: field.checkbox_score ?? (field.max_score || 25),
                file_score: field.file_score ?? 0
            }];

        existingSubs.forEach(s => addSubInputConfigRow(s));
    }

    const targetModal = document.getElementById('fieldEditorModal') || document.getElementById('editKpiFieldModal');
    if (targetModal) safeOpenModal(targetModal.id);
}
window.openEditKpiFieldModal = openEditKpiFieldModal;

export function closeFieldEditorModal() {
    const modal = document.getElementById('fieldEditorModal') || document.getElementById('editKpiFieldModal');
    if (modal) safeCloseModal(modal.id);
}
window.closeFieldEditorModal = closeFieldEditorModal;
window.closeEditKpiFieldModal = closeFieldEditorModal;

export async function handleSaveFieldSubmit(e) {
    if (e) e.preventDefault();

    const tabId = document.getElementById('editorTabId') ? document.getElementById('editorTabId').value : null;
    const oldKey = document.getElementById('editorOldFieldKey') ? document.getElementById('editorOldFieldKey').value : '';

    const keyEl = document.getElementById('mFieldKey') || document.getElementById('mKpiFieldKey');
    const key = keyEl ? keyEl.value.trim() : `field_${Date.now()}`;

    const labelEl = document.getElementById('mFieldLabel') || document.getElementById('mKpiFieldLabel');
    const label = labelEl ? labelEl.value.trim() : '';

    if (!label) return alert("Label Kriteria tidak boleh kosong!");

    const maxScoreEl = document.getElementById('mFieldMaxScore') || document.getElementById('mKpiFieldMaxPoints');
    const maxScore = parseInt((maxScoreEl ? maxScoreEl.value : 0) || 25, 10);

    const scoringModeEl = document.getElementById('mFieldScoringMode');
    const scoringMode = scoringModeEl ? scoringModeEl.value : 'sum';

    const descEl = document.getElementById('mFieldDesc') || document.getElementById('mKpiFieldDesc');
    const desc = descEl ? descEl.value.trim() : '';

    const reqEvEl = document.getElementById('mFieldRequireEvidence') || document.getElementById('mKpiFieldRequireEvidence');
    const requireEvidence = reqEvEl ? Boolean(reqEvEl.checked) : false;

    const subInputs = [];
    const cards = document.querySelectorAll('#subInputsConfigList .sub-input-config-card');

    if (cards.length > 0) {
        cards.forEach((card, idx) => {
            const type = card.querySelector('.sub-in-type')?.value || 'text';
            const subLabel = card.querySelector('.sub-in-label')?.value.trim() || '';
            const scorePerItem = parseInt(card.querySelector('.sub-in-score-per-item')?.value || 0, 10);
            const checkboxScore = parseInt(card.querySelector('.sub-in-checkbox-score')?.value || 0, 10);
            const fileScore = parseInt(card.querySelector('.sub-in-file-score')?.value || 0, 10);

            const options = [];
            if (type === 'select' || type === 'paired_list' || type === 'paired_text_select') {
                card.querySelectorAll('.sub-options-list > div').forEach(optRow => {
                    const l = optRow.querySelector('.opt-label')?.value.trim() || '';
                    const s = parseInt(optRow.querySelector('.opt-score')?.value || 0, 10);
                    if (l) options.push({ label: l, score: s });
                });
            }

            subInputs.push({
                id: `part_${idx + 1}`,
                type,
                label: subLabel,
                options,
                score_per_item: scorePerItem,
                checkbox_score: checkboxScore,
                file_score: fileScore
            });
        });
    }

    const primaryInput = subInputs[0] || { type: 'text', options: [], score_per_item: 0 };

    const fieldData = {
        key,
        label,
        type: subInputs.length > 1 ? 'multi' : primaryInput.type,
        scoring_mode: scoringMode,
        require_evidence: requireEvidence,
        max_score: maxScore,
        description: desc,
        options: primaryInput.options || [],
        score_per_item: primaryInput.score_per_item || 0,
        sub_inputs: subInputs
    };

    let targetTab = adminStore.kpiSchema.find(t => String(t.id) === String(tabId));
    if (!targetTab && adminStore.kpiSchema.length > 0) {
        targetTab = adminStore.kpiSchema[adminStore.activeKpiTabIdx] || adminStore.kpiSchema[0];
    }

    if (!targetTab) return alert("Tab Sheet tidak ditemukan!");
    if (!targetTab.fields) targetTab.fields = [];

    if (oldKey) {
        const idx = targetTab.fields.findIndex(f => String(f.key) === String(oldKey));
        if (idx !== -1) targetTab.fields[idx] = fieldData;
        else targetTab.fields.push(fieldData);
    } else {
        targetTab.fields.push(fieldData);
    }

    await saveKpiSchemaToServer();
    closeFieldEditorModal();
}
window.handleSaveFieldSubmit = handleSaveFieldSubmit;
window.handleSaveKpiFieldSubmit = handleSaveFieldSubmit;

export async function handleDeleteKpiField(tabId, fieldKey) {
    if (!confirm(`Hapus kriteria [${fieldKey}]?`)) return;

    let tab = adminStore.kpiSchema.find(t => String(t.id) === String(tabId));
    if (!tab) {
        tab = adminStore.kpiSchema.find(t => (t.fields || []).some(f => String(f.key) === String(fieldKey)));
    }

    if (tab && tab.fields) {
        tab.fields = tab.fields.filter(f => String(f.key) !== String(fieldKey));
        await saveKpiSchemaToServer();
    }
}
window.handleDeleteKpiField = handleDeleteKpiField;

async function saveKpiSchemaToServer(silent = false) {
    try {
        const res = await fetchAPI('/kpi/schema', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(adminStore.kpiSchema)
        });

        if (res && res.ok) {
            if (!silent) alert("Struktur Form KPI berhasil disimpan!");
            await loadKpiSchema();
            if (typeof window.renderDynamicKpiForm === 'function') {
                window.renderDynamicKpiForm();
            }
        } else {
            const errJson = await res.json().catch(() => ({}));
            alert("Error menyimpan skema: " + (errJson.detail || "Gagal menyimpan"));
        }
    } catch (err) {
        alert("Error jaringan: " + err.message);
    }
}