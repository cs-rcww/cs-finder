const adminName = localStorage.getItem('adminName');
const adminToken = localStorage.getItem('adminToken');
if (!adminName || !adminToken) {
    window.location.href = 'admin-login.html';
} else {
    document.getElementById('welcomeText').textContent = `ยินดีต้อนรับ, ${adminName}`;
}

let currentTab = 'buildings';
let buildingsData = [];
let roomsData = [];
let lecturersData = [];
let editingId = null;

function escapeHtml(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

async function authFetch(url, options = {}) {
    const headers = { ...(options.headers || {}), Authorization: `Bearer ${adminToken}` };
    const res = await fetch(url, { ...options, headers });
    if (res.status === 401) {
        localStorage.removeItem('adminName');
        localStorage.removeItem('adminToken');
        window.location.href = 'admin-login.html';
        throw new Error('Unauthorized');
    }
    return res;
}

async function loadAllData() {
    const [bRes, rRes, lRes] = await Promise.all([
        authFetch('/api/admin/buildings'),
        authFetch('/api/admin/rooms'),
        authFetch('/api/admin/lecturers')
    ]);
    const [bJson, rJson, lJson] = await Promise.all([bRes.json(), rRes.json(), lRes.json()]);
    buildingsData = bJson.data || [];
    roomsData = rJson.data || [];
    lecturersData = lJson.data || [];
    renderTable();
}

function switchTab(tab) {
    currentTab = tab;
    document.querySelectorAll('.menu-card').forEach(el => el.classList.remove('active'));
    document.getElementById(`card-${tab}`).classList.add('active');

    const titles = {
        buildings: ['จัดการข้อมูลตึก', '+ เพิ่มข้อมูลตึก'],
        rooms: ['จัดการข้อมูลห้องเรียนและห้องพักอาจารย์', '+ เพิ่มข้อมูลห้อง'],
        lecturers: ['จัดการข้อมูลอาจารย์', '+ เพิ่มข้อมูลอาจารย์']
    };
    document.getElementById('panelTitle').textContent = titles[tab][0];
    document.getElementById('addBtn').textContent = titles[tab][1];
    renderTable();
}

function renderTable() {
    const container = document.getElementById('tableContainer');
    if (currentTab === 'buildings') {
        if (buildingsData.length === 0) {
            container.innerHTML = '<p class="empty-row">ยังไม่มีข้อมูลตึก</p>';
            return;
        }
        container.innerHTML = `
            <table>
                <thead>
                    <tr>
                        <th>รหัสตึก</th>
                        <th>ชื่อตึก</th>
                        <th>พิกัด Google Maps</th>
                        <th>จัดการ</th>
                    </tr>
                </thead>
                <tbody>
                    ${buildingsData.map(b => `
                        <tr>
                            <td><strong>${escapeHtml(b.building_code)}</strong></td>
                            <td>${escapeHtml(b.building_name)}</td>
                            <td>${b.latitude && b.longitude ? `${escapeHtml(b.latitude)}, ${escapeHtml(b.longitude)}` : '-'}</td>
                            <td>
                                <button class="btn-edit" onclick="openEditModal(${b.building_id})">แก้ไข</button>
                                <button class="btn-delete" onclick="deleteItem(${b.building_id})">ลบ</button>
                            </td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>`;
    } else if (currentTab === 'rooms') {
        if (roomsData.length === 0) {
            container.innerHTML = '<p class="empty-row">ยังไม่มีข้อมูลห้อง</p>';
            return;
        }
        container.innerHTML = `
            <table>
                <thead>
                    <tr>
                        <th>รหัสห้อง</th>
                        <th>ชื่อห้อง</th>
                        <th>ตึก</th>
                        <th>ชั้น</th>
                        <th>ประเภทห้อง</th>
                        <th>ตำแหน่งห้อง</th>
                        <th>แผนผัง</th>
                        <th>จัดการ</th>
                    </tr>
                </thead>
                <tbody>
                    ${roomsData.map(r => `
                        <tr>
                            <td><strong>${escapeHtml(r.room_code)}</strong></td>
                            <td>${escapeHtml(r.room_name)}</td>
                            <td>${escapeHtml(r.building_code)} - ${escapeHtml(r.building_name)}</td>
                            <td>ชั้น ${escapeHtml(r.floor)}</td>
                            <td><span class="badge ${r.room_type === 'office' ? 'office' : 'classroom'}">${r.room_type === 'office' ? 'ห้องพักอาจารย์' : 'ห้องเรียน'}</span></td>
                            <td>${escapeHtml(r.room_position || '-')}</td>
                            <td>${r.floor_plan_img ? `<img class="thumb" src="${escapeHtml(r.floor_plan_img)}" alt="แผนผัง">` : '-'}</td>
                            <td>
                                <button class="btn-edit" onclick="openEditModal(${r.room_id})">แก้ไข</button>
                                <button class="btn-delete" onclick="deleteItem(${r.room_id})">ลบ</button>
                            </td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>`;
    } else if (currentTab === 'lecturers') {
        if (lecturersData.length === 0) {
            container.innerHTML = '<p class="empty-row">ยังไม่มีข้อมูลอาจารย์</p>';
            return;
        }
        container.innerHTML = `
            <table>
                <thead>
                    <tr>
                        <th>รหัสอาจารย์</th>
                        <th>ชื่ออาจารย์</th>
                        <th>ตึก</th>
                        <th>ห้องพัก</th>
                        <th>จัดการ</th>
                    </tr>
                </thead>
                <tbody>
                    ${lecturersData.map(l => `
                        <tr>
                            <td><strong>${escapeHtml(l.lecturer_code)}</strong></td>
                            <td>${escapeHtml(l.name)}</td>
                            <td>${escapeHtml(l.building_code)} - ${escapeHtml(l.building_name)}</td>
                            <td>${escapeHtml(l.room_code)} (${escapeHtml(l.room_name)})</td>
                            <td>
                                <button class="btn-edit" onclick="openEditModal(${l.lecturer_id})">แก้ไข</button>
                                <button class="btn-delete" onclick="deleteItem(${l.lecturer_id})">ลบ</button>
                            </td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>`;
    }
}

function openAddModal() {
    editingId = null;
    renderForm(null);
    document.getElementById('formModal').classList.remove('hidden');
}

function openEditModal(id) {
    editingId = id;
    let item = null;
    if (currentTab === 'buildings') item = buildingsData.find(b => b.building_id === id);
    if (currentTab === 'rooms') item = roomsData.find(r => r.room_id === id);
    if (currentTab === 'lecturers') item = lecturersData.find(l => l.lecturer_id === id);
    renderForm(item);
    document.getElementById('formModal').classList.remove('hidden');
}

function closeModal() {
    document.getElementById('formModal').classList.add('hidden');
}

function updateLecturerRoomsDropdown(selectedBuildingId, selectedRoomId = '') {
    const roomSelect = document.getElementById('f_room_id');
    if (!roomSelect) return;
    const filtered = roomsData.filter(r => String(r.building_id) === String(selectedBuildingId));
    if (filtered.length === 0) {
        roomSelect.innerHTML = '<option value="">-- ไม่มีห้องในตึกนี้ --</option>';
        return;
    }
    roomSelect.innerHTML = filtered.map(r => `
        <option value="${r.room_id}" ${String(r.room_id) === String(selectedRoomId) ? 'selected' : ''}>
            ${escapeHtml(r.room_code)} - ${escapeHtml(r.room_name)} (${r.room_type === 'office' ? 'ห้องพักอาจารย์' : 'ห้องเรียน'})
        </option>
    `).join('');
}

function renderForm(item) {
    const form = document.getElementById('crudForm');
    const title = document.getElementById('modalTitle');
    const isEdit = Boolean(item);

    if (currentTab === 'buildings') {
        title.textContent = isEdit ? 'แก้ไขข้อมูลตึก' : 'เพิ่มข้อมูลตึก';
        form.innerHTML = `
            <div class="form-group">
                <label>รหัสตึก *</label>
                <input type="text" id="f_building_code" value="${escapeHtml(item?.building_code || '')}" placeholder="เช่น CS-01" required>
            </div>
            <div class="form-group">
                <label>ชื่อตึก *</label>
                <input type="text" id="f_building_name" value="${escapeHtml(item?.building_name || '')}" placeholder="เช่น อาคารภาควิชาวิทยาการคอมพิวเตอร์" required>
            </div>
            <div class="form-row">
                <div class="form-group">
                    <label>ละติจูด (Latitude)</label>
                    <input type="text" id="f_latitude" value="${escapeHtml(item?.latitude || '')}" placeholder="เช่น 7.00912000">
                </div>
                <div class="form-group">
                    <label>ลองจิจูด (Longitude)</label>
                    <input type="text" id="f_longitude" value="${escapeHtml(item?.longitude || '')}" placeholder="เช่น 100.49910000">
                </div>
            </div>
            <p class="hint">ใส่พิกัดจาก Google Maps เพื่อให้ผู้ใช้กดเปิดดูตำแหน่งตึกได้</p>
            <div class="modal-actions">
                <button type="button" class="btn-cancel" onclick="closeModal()">ยกเลิก</button>
                <button type="submit" class="btn-primary">บันทึก</button>
            </div>`;
    } else if (currentTab === 'rooms') {
        if (buildingsData.length === 0) {
            alert('กรุณาเพิ่มข้อมูลตึกใน "1. ตารางตึก" ก่อนเพิ่มห้อง');
            closeModal();
            return;
        }
        title.textContent = isEdit ? 'แก้ไขข้อมูลห้อง' : 'เพิ่มข้อมูลห้อง';
        form.innerHTML = `
            <div class="form-group">
                <label>ตึก *</label>
                <select id="f_building_id" required>
                    ${buildingsData.map(b => `<option value="${b.building_id}" ${item?.building_id === b.building_id ? 'selected' : ''}>${escapeHtml(b.building_code)} - ${escapeHtml(b.building_name)}</option>`).join('')}
                </select>
            </div>
            <div class="form-row">
                <div class="form-group">
                    <label>รหัสห้อง *</label>
                    <input type="text" id="f_room_code" value="${escapeHtml(item?.room_code || '')}" placeholder="เช่น CS203" required>
                </div>
                <div class="form-group">
                    <label>ชื่อห้อง *</label>
                    <input type="text" id="f_room_name" value="${escapeHtml(item?.room_name || '')}" placeholder="เช่น ห้องปฏิบัติการคอมพิวเตอร์" required>
                </div>
            </div>
            <div class="form-row">
                <div class="form-group">
                    <label>ประเภทห้อง *</label>
                    <select id="f_room_type" required>
                        <option value="classroom" ${item?.room_type === 'classroom' ? 'selected' : ''}>ห้องเรียน</option>
                        <option value="office" ${item?.room_type === 'office' ? 'selected' : ''}>ห้องพักอาจารย์</option>
                    </select>
                </div>
                <div class="form-group">
                    <label>ชั้น *</label>
                    <input type="number" id="f_floor" value="${escapeHtml(item?.floor ?? 1)}" required>
                </div>
            </div>
            <div class="form-group">
                <label>ตำแหน่งห้อง</label>
                <input type="text" id="f_room_position" value="${escapeHtml(item?.room_position || '')}" placeholder="เช่น ฝั่งซ้ายมือติดกระจก / ประตูที่ 2">
            </div>
            <div class="form-group">
                <label>คำอธิบายเส้นทางเดินภายในอาคาร</label>
                <textarea id="f_direction_note" rows="3" placeholder="เช่น ขึ้นบันไดมาชั้น 2 ผ่านห้องน้ำฝั่งขวา เลี้ยวซ้ายตรงไปสุดทางเดิน">${escapeHtml(item?.direction_note || '')}</textarea>
            </div>
            <div class="form-group">
                <label>รูปแผนผังอาคาร (.png, .jpg)</label>
                <input type="file" id="f_floor_plan" accept="image/png,image/jpeg,image/webp,image/gif">
                <input type="hidden" id="f_existing_floor_plan" value="${escapeHtml(item?.floor_plan_img || '')}">
                ${item?.floor_plan_img ? `<p class="hint">รูปปัจจุบัน: ${escapeHtml(item.floor_plan_img)} (เลือกไฟล์ใหม่หากต้องการเปลี่ยน)</p>` : ''}
            </div>
            <div class="modal-actions">
                <button type="button" class="btn-cancel" onclick="closeModal()">ยกเลิก</button>
                <button type="submit" class="btn-primary">บันทึก</button>
            </div>`;
    } else if (currentTab === 'lecturers') {
        if (buildingsData.length === 0 || roomsData.length === 0) {
            alert('กรุณาเพิ่มข้อมูลตึกและห้องก่อนเพิ่มข้อมูลอาจารย์');
            closeModal();
            return;
        }
        title.textContent = isEdit ? 'แก้ไขข้อมูลอาจารย์' : 'เพิ่มข้อมูลอาจารย์';
        const defaultBuildingId = item?.building_id || buildingsData[0].building_id;
        form.innerHTML = `
            <div class="form-group">
                <label>รหัสอาจารย์ *</label>
                <input type="text" id="f_lecturer_code" value="${escapeHtml(item?.lecturer_code || '')}" placeholder="เช่น LEC-001" required>
            </div>
            <div class="form-group">
                <label>ชื่ออาจารย์ *</label>
                <input type="text" id="f_name" value="${escapeHtml(item?.name || '')}" placeholder="เช่น อ.สมชาย ใจดี" required>
            </div>
            <div class="form-group">
                <label>รหัสตึก / ชื่อตึก *</label>
                <select id="f_building_id" onchange="updateLecturerRoomsDropdown(this.value)" required>
                    ${buildingsData.map(b => `<option value="${b.building_id}" ${String(defaultBuildingId) === String(b.building_id) ? 'selected' : ''}>${escapeHtml(b.building_code)} - ${escapeHtml(b.building_name)}</option>`).join('')}
                </select>
            </div>
            <div class="form-group">
                <label>ห้องพัก *</label>
                <select id="f_room_id" required></select>
            </div>
            <div class="modal-actions">
                <button type="button" class="btn-cancel" onclick="closeModal()">ยกเลิก</button>
                <button type="submit" class="btn-primary">บันทึก</button>
            </div>`;
        updateLecturerRoomsDropdown(defaultBuildingId, item?.room_id || '');
    }
}

document.getElementById('crudForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
        let res;
        if (currentTab === 'buildings') {
            const payload = {
                building_code: document.getElementById('f_building_code').value,
                building_name: document.getElementById('f_building_name').value,
                latitude: document.getElementById('f_latitude').value,
                longitude: document.getElementById('f_longitude').value
            };
            const url = editingId ? `/api/admin/buildings/${editingId}` : '/api/admin/buildings';
            res = await authFetch(url, {
                method: editingId ? 'PUT' : 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });
        } else if (currentTab === 'rooms') {
            const formData = new FormData();
            formData.append('building_id', document.getElementById('f_building_id').value);
            formData.append('room_code', document.getElementById('f_room_code').value);
            formData.append('room_name', document.getElementById('f_room_name').value);
            formData.append('room_type', document.getElementById('f_room_type').value);
            formData.append('floor', document.getElementById('f_floor').value);
            formData.append('room_position', document.getElementById('f_room_position').value);
            formData.append('direction_note', document.getElementById('f_direction_note').value);
            formData.append('existing_floor_plan', document.getElementById('f_existing_floor_plan').value);
            const fileInput = document.getElementById('f_floor_plan');
            if (fileInput.files[0]) {
                formData.append('floor_plan', fileInput.files[0]);
            }
            const url = editingId ? `/api/admin/rooms/${editingId}` : '/api/admin/rooms';
            res = await authFetch(url, {
                method: editingId ? 'PUT' : 'POST',
                body: formData
            });
        } else if (currentTab === 'lecturers') {
            const payload = {
                lecturer_code: document.getElementById('f_lecturer_code').value,
                name: document.getElementById('f_name').value,
                building_id: document.getElementById('f_building_id').value,
                room_id: document.getElementById('f_room_id').value
            };
            if (!payload.room_id) {
                alert('กรุณาเลือกห้องพัก (หรือเพิ่มห้องในตึกนี้ก่อน)');
                return;
            }
            const url = editingId ? `/api/admin/lecturers/${editingId}` : '/api/admin/lecturers';
            res = await authFetch(url, {
                method: editingId ? 'PUT' : 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });
        }

        const data = await res.json();
        if (!data.success) {
            alert(data.message || 'เกิดข้อผิดพลาดในการบันทึกข้อมูล');
            return;
        }
        closeModal();
        await loadAllData();
    } catch (err) {
        console.error(err);
        alert('ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้');
    }
});

async function deleteItem(id) {
    if (!confirm('ยืนยันการลบข้อมูลนี้?')) return;
    try {
        const res = await authFetch(`/api/admin/${currentTab}/${id}`, { method: 'DELETE' });
        const data = await res.json();
        if (!data.success) {
            alert(data.message || 'ไม่สามารถลบข้อมูลได้');
            return;
        }
        await loadAllData();
    } catch (err) {
        console.error(err);
        alert('ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้');
    }
}

async function logout() {
    try {
        await authFetch('/api/admin/logout', { method: 'POST' });
    } catch (_) {}
    localStorage.removeItem('adminName');
    localStorage.removeItem('adminToken');
    window.location.href = 'admin-login.html';
}

loadAllData();
