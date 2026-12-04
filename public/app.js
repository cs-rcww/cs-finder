let searchTimer = null;

function escapeHtml(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

async function searchRooms(query = '') {
    const container = document.getElementById('resultList');
    try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(query)}`);
        if (!res.ok) throw new Error('API Error');
        const data = await res.json();
        container.innerHTML = '';

        if (data.length === 0) {
            container.innerHTML = '<p class="empty-state">ไม่พบข้อมูลห้องเรียนหรืออาจารย์ที่ค้นหา</p>';
            return;
        }

        data.forEach(item => {
            const isOffice = item.room_type === 'office';
            const card = document.createElement('div');
            card.className = 'card';

            const subInfo = item.lecturer_name
                ? `${item.lecturer_name} • ${item.building_name}`
                : item.building_name;

            card.innerHTML = `
                <div class="card-top">
                    <span class="badge ${isOffice ? 'office' : 'classroom'}">${isOffice ? 'ห้องพักอาจารย์' : 'ห้องเรียน'}</span>
                    <span class="floor-tag">ชั้น ${escapeHtml(item.floor)}</span>
                </div>
                <h3>${escapeHtml(item.room_code)} — ${escapeHtml(item.room_name)}</h3>
                <p>${escapeHtml(subInfo)}</p>
            `;
            card.addEventListener('click', () => openDetailModal(item));
            container.appendChild(card);
        });
    } catch (err) {
        console.error(err);
        container.innerHTML = '<p class="empty-state">ไม่สามารถเชื่อมต่อฐานข้อมูลได้ กรุณาลองใหม่อีกครั้ง</p>';
    }
}

function openDetailModal(item) {
    const isOffice = item.room_type === 'office';
    const badge = document.getElementById('modalBadge');
    badge.className = `badge ${isOffice ? 'office' : 'classroom'}`;
    badge.textContent = isOffice ? 'ห้องพักอาจารย์' : 'ห้องเรียน';

    document.getElementById('modalTitle').textContent = `${item.room_code} — ${item.room_name}`;
    document.getElementById('modalSubTitle').textContent = `${item.building_code} • ${item.building_name}`;

    document.getElementById('modalBuilding').textContent = item.building_name;
    document.getElementById('modalRoomCode').textContent = item.room_code;
    document.getElementById('modalFloor').textContent = `ชั้น ${item.floor}`;
    document.getElementById('modalRoomType').textContent = isOffice ? 'ห้องพักอาจารย์' : 'ห้องเรียน';
    document.getElementById('modalPosition').textContent = item.room_position || '-';

    const lecturerBox = document.getElementById('lecturerBox');
    if (item.lecturer_name) {
        lecturerBox.style.display = 'block';
        document.getElementById('modalLecturer').textContent = item.lecturer_name;
    } else {
        lecturerBox.style.display = 'none';
    }

    document.getElementById('modalDirection').textContent = item.direction_note || 'ไม่มีคำอธิบายเส้นทางเพิ่มเติม';

    const floorImg = document.getElementById('modalFloorImg');
    if (item.floor_plan_img) {
        floorImg.src = item.floor_plan_img;
        floorImg.style.display = 'block';
        floorImg.onerror = () => { floorImg.style.display = 'none'; };
    } else {
        floorImg.style.display = 'none';
    }

    const navBtn = document.getElementById('navigateBtn');
    if (item.latitude && item.longitude) {
        navBtn.href = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(item.latitude)},${encodeURIComponent(item.longitude)}`;
        navBtn.classList.remove('hidden');
    } else {
        navBtn.classList.add('hidden');
    }

    document.getElementById('detailModal').classList.remove('hidden');
}

document.getElementById('closeModal').addEventListener('click', () => {
    document.getElementById('detailModal').classList.add('hidden');
});

document.getElementById('detailModal').addEventListener('click', (e) => {
    if (e.target.id === 'detailModal') {
        document.getElementById('detailModal').classList.add('hidden');
    }
});

document.getElementById('searchInput').addEventListener('input', (e) => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
        searchRooms(e.target.value);
    }, 180);
});

searchRooms();
