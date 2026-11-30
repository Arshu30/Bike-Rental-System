const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
const safeImg = s => typeof s === 'string' && /^data:image\/(png|jpe?g|webp|gif);base64,/i.test(s) ? s : '';
const tbl = (h, r) => r.length ? `<table><thead><tr>${h.map(x => `<th scope="col">${x}</th>`).join('')}</tr></thead><tbody>${r.join('')}</tbody></table>` : '<p class="small muted">No records yet.</p>';
const load = (k, def) => { try { const v = localStorage.getItem(k); return v !== null ? JSON.parse(v) : def; } catch { return def; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { notify('Storage full! Delete an old bike or use a smaller image.'); } };

let isReg = false, tTimer;
let users = load('nf_users', [
  { name: 'Demo Owner', email: 'owner@demo.com', pass: '1234', role: 'Owner' },
  { name: 'Demo Renter', email: 'renter@demo.com', pass: '1234', role: 'Renter' },
  { name: 'System Admin', email: 'admin@demo.com', pass: '1234', role: 'Admin' }
]);
if (!users.some(u => u.email === 'admin@demo.com')) users.push({ name: 'System Admin', email: 'admin@demo.com', pass: '1234', role: 'Admin' });
let bikes = load('nf_bikes', [
  { id: 1, model: 'Royal Enfield Classic 350', loc: 'Main Gate', rate: 600, img: '', status: 'Available', owner: 'owner@demo.com' },
  { id: 2, model: 'Honda Activa 6G', loc: 'Law Gate', rate: 300, img: '', status: 'Available', owner: 'owner@demo.com' },
  { id: 3, model: 'Yamaha MT-15', loc: 'Model Town', rate: 550, img: '', status: 'Booked', owner: 'owner@demo.com' }
]);
let bookings = load('nf_bookings', [
  { id: 101, bikeId: 3, model: 'Yamaha MT-15', rate: 550, owner: 'owner@demo.com', renter: 'renter@demo.com', renterName: 'Demo Renter', status: 'Approved' }
]);
const syncBikeStates = () => bikes.forEach(b => { b.status = bookings.some(k => k.bikeId === b.id && k.status === 'Approved') ? 'Booked' : 'Available'; });
syncBikeStates();
let user = load('nf_user', null);
if (user) user = users.find(u => u.email === user.email) || null;
let tab = user && user.role !== 'Renter' ? 'dash' : 'browse';

function notify(msg) {
  $('toast').textContent = msg; $('toast').classList.add('show');
  clearTimeout(tTimer); tTimer = setTimeout(() => $('toast').classList.remove('show'), 2500);
}
function sync() { save('nf_users', users); save('nf_bikes', bikes); save('nf_bookings', bookings); save('nf_user', user); render(); }
function compressImg(file, cb) {
  if (!file.type.startsWith('image/')) return notify('Please select a valid image file.');
  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onload = () => {
      if (!img.width || !img.height) return notify('Could not read image.');
      const c = document.createElement('canvas'), scale = Math.min(1, 400 / img.width);
      c.width = img.width * scale; c.height = img.height * scale;
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      cb(c.toDataURL('image/jpeg', 0.7));
    };
    img.onerror = () => notify('Could not read image.');
    img.src = reader.result;
  };
  reader.readAsDataURL(file);
}
function setMode(reg) {
  isReg = reg;
  $('authBtn').textContent = isReg ? 'Register Account' : 'Login';
  $('tabLogin').className = isReg ? 'btn-sec' : '';
  $('tabReg').className = isReg ? '' : 'btn-sec';
  $('tabLogin').setAttribute('aria-pressed', String(!isReg));
  $('tabReg').setAttribute('aria-pressed', String(isReg));
  $('authName').classList.toggle('hidden', !isReg);
  $('authRole').classList.toggle('hidden', !isReg);
  $('authPass').autocomplete = isReg ? 'new-password' : 'current-password';
  $('authErr').textContent = '';
  ['authName', 'authEmail', 'authPass'].forEach(i => $(i).removeAttribute('aria-invalid'));
}
function handleAuth(e) {
  e.preventDefault();
  const fail = (msg, el) => { $('authErr').textContent = msg; if (el) { el.setAttribute('aria-invalid', 'true'); el.focus(); } notify(msg); };
  const name = $('authName').value.trim(), email = $('authEmail').value.trim().toLowerCase();
  const pass = $('authPass').value.trim(), role = $('authRole').value;
  $('authErr').textContent = '';
  if (isReg && !name) return fail('Enter your full name', $('authName'));
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail('Enter a valid email', $('authEmail'));
  if (pass.length < 4) return fail('Password must be at least 4 characters', $('authPass'));
  if (isReg) {
    if (users.some(u => u.email === email)) return fail('Email already registered', $('authEmail'));
    user = { name, email, pass, role: role === 'Owner' ? 'Owner' : 'Renter' };
    users.push(user); notify('Account created!');
  } else {
    const found = users.find(u => u.email === email && u.pass === pass);
    if (!found) return fail('Invalid email or password', $('authPass'));
    user = found; notify(`Welcome back, ${user.name}`);
  }
  tab = user.role === 'Renter' ? 'browse' : 'dash';
  $('authForm').reset(); setMode(false); sync();
}
function logout() { user = null; resetForm(); setMode(false); sync(); }
function saveBike(e) {
  e.preventDefault();
  if (!user || user.role !== 'Owner') return;
  const id = $('bikeId').value, model = $('bikeModel').value.trim();
  const loc = $('bikeLoc').value.trim(), rate = Number($('bikeRate').value);
  if (!model || !loc || !Number.isFinite(rate) || rate < 50) return notify('Enter valid model, location & rate (>= ₹50)');
  const commit = img => {
    if (id) {
      const b = bikes.find(x => x.id === Number(id) && x.owner === user.email);
      if (!b) { resetForm(); return notify('Bike no longer exists.'); }
      Object.assign(b, { model, loc, rate });
      if (img) b.img = img;
      notify('Bike updated');
    } else {
      bikes.push({ id: Date.now(), model, loc, rate, img: img || '', status: 'Available', owner: user.email });
      notify('Bike listed!');
    }
    resetForm(); sync();
  };
  const file = $('bikeImg')?.files?.[0];
  file ? compressImg(file, commit) : commit(null);
}
function editBike(id) {
  const b = bikes.find(x => x.id === id && x.owner === user.email);
  if (!b) return;
  $('bikeId').value = b.id; $('bikeModel').value = b.model;
  $('bikeLoc').value = b.loc; $('bikeRate').value = b.rate;
  $('formHeading').textContent = 'Edit Bike';
  $('cancelEdit').classList.remove('hidden');
  tab = 'dash'; render();
  $('ownerForm').scrollIntoView({ behavior: 'smooth' });
}
function resetForm() {
  ['bikeId', 'bikeModel', 'bikeLoc', 'bikeRate', 'bikeImg'].forEach(i => { if ($(i)) $(i).value = ''; });
  $('formHeading').textContent = 'List a New Bike';
  $('cancelEdit').classList.add('hidden');
}
function deleteBike(id) {
  const b = bikes.find(x => x.id === id);
  if (!b || (user.role !== 'Admin' && b.owner !== user.email)) return;
  if (b.status === 'Booked') return notify('Cannot delete a booked bike! Mark it returned first.');
  if (!confirm('Delete this bike listing?')) return;
  bikes = bikes.filter(x => x.id !== id);
  bookings = bookings.filter(k => k.bikeId !== id || k.status === 'Returned');
  if (Number($('bikeId').value) === id) resetForm();
  notify('Bike deleted'); sync();
}
function deleteUser(email) {
  const target = users.find(u => u.email === email);
  if (!target || user.role !== 'Admin' || target.role === 'Admin') return;
  if (!confirm(`Remove user ${target.name}?`)) return;
  users = users.filter(u => u.email !== email);
  bikes = bikes.filter(b => b.owner !== email);
  bookings = bookings.filter(k => (k.renter !== email && k.owner !== email) || k.status === 'Returned');
  syncBikeStates(); notify('User removed'); sync();
}
function bookBike(id) {
  const b = bikes.find(x => x.id === id);
  if (!b || b.status !== 'Available' || user.role !== 'Renter') return;
  if (bookings.some(k => k.bikeId === id && k.renter === user.email && k.status === 'Pending')) return notify('Request already pending');
  bookings.push({ id: Date.now(), bikeId: id, model: b.model, rate: b.rate, owner: b.owner, renter: user.email, renterName: user.name, status: 'Pending' });
  notify('Booking request sent!'); sync();
}
function cancelBooking(id) {
  const bk = bookings.find(k => k.id === id && k.renter === user.email && k.status === 'Pending');
  if (!bk) return;
  bk.status = 'Cancelled'; notify('Booking cancelled'); sync();
}
function setStatus(id, status) {
  const bk = bookings.find(k => k.id === id && k.owner === user.email);
  if (!bk) return;
  const b = bikes.find(x => x.id === bk.bikeId);
  if (status === 'Approved' && b && b.status === 'Booked') return notify('Bike is already booked!');
  bk.status = status; syncBikeStates(); notify(`Booking marked ${status}`); sync();
}
function render() {
  $('authBox').classList.toggle('hidden', !!user);
  $('app').classList.toggle('hidden', !user);
  $('navUser').innerHTML = user ? `
    <button type="button" class="btn-sm ${tab === 'browse' ? '' : 'btn-sec'}" data-act="tab" data-val="browse"${tab === 'browse' ? ' aria-current="page"' : ''}>Browse Bikes</button>
    <button type="button" class="btn-sm ${tab === 'dash' ? '' : 'btn-sec'}" data-act="tab" data-val="dash"${tab === 'dash' ? ' aria-current="page"' : ''}>Dashboard</button>
    <span>${esc(user.name)} (${esc(user.role)})</span>
    <button type="button" class="btn-sm btn-del" data-act="logout">Logout</button>` : '';
  document.title = user ? `${tab === 'dash' ? `${user.role} Dashboard` : 'Browse Bikes'} | NexaForge` : 'NexaForge - Bike Rental System';
  if (!user) return;
  $('browseView').classList.toggle('hidden', tab !== 'browse');
  $('dashView').classList.toggle('hidden', tab !== 'dash');
  const q = $('search').value.toLowerCase(), f = $('filterStatus').value;
  const list = bikes.filter(b => (b.model.toLowerCase().includes(q) || b.loc.toLowerCase().includes(q)) && (f === 'All' || b.status === f));
  $('bikeGrid').innerHTML = list.map(b => `<div class="bike">
      ${safeImg(b.img) ? `<img src="${esc(b.img)}" class="bike-img" alt="${esc(b.model)}">` : ''}
      <div class="bike-top"><b>${esc(b.model)}</b><span class="badge ${esc(b.status)}">${esc(b.status)}</span></div>
      <p>Area: ${esc(b.loc)} | <b>₹${b.rate}/day</b></p>
      ${user.role === 'Renter' && b.status === 'Available' ? `<button type="button" class="btn-sm" data-act="book" data-id="${b.id}">Book Now</button>` : ''}
      ${user.role === 'Owner' && b.owner === user.email ? `<button type="button" class="btn-sm" data-act="edit" data-id="${b.id}">Edit</button>` : ''}
      ${(user.role === 'Admin' || (user.role === 'Owner' && b.owner === user.email)) ? `<button type="button" class="btn-sm btn-del" data-act="delBike" data-id="${b.id}">Delete</button>` : ''}
    </div>`).join('') || '<p class="muted">No matching bikes found.</p>';
  const myBk = bookings.filter(k => user.role === 'Admin' ? true : user.role === 'Owner' ? k.owner === user.email : k.renter === user.email);
  const myBikes = user.role === 'Owner' ? bikes.filter(b => b.owner === user.email) : bikes;
  const count = (arr, st) => arr.filter(x => x.status === st).length;
  const pend = count(myBk, 'Pending'), appr = count(myBk, 'Approved'), ret = count(myBk, 'Returned');
  const rev = myBk.filter(k => k.status === 'Approved' || k.status === 'Returned').reduce((s, k) => s + k.rate, 0);
  $('dashTitle').textContent = `${user.role} Dashboard`;
  const stats = user.role === 'Renter'
    ? [['Available Bikes', count(bikes, 'Available')], ['My Bookings', myBk.length], ['Pending', pend], ['Total Spent', `₹${rev}`]]
    : user.role === 'Owner'
    ? [['My Bikes', myBikes.length], ['Available Now', count(myBikes, 'Available')], ['Pending Requests', pend], ['My Earnings', `₹${rev}`]]
    : [['Total Users', users.length], ['Total Bikes', bikes.length], ['Pending Requests', pend], ['Platform Revenue', `₹${rev}`]];
  $('reports').innerHTML = stats.map(([l, v]) => `<div class="stat"><p>${l}</p><strong>${v}</strong></div>`).join('');
  const avail = count(myBikes, 'Available'), booked = count(myBikes, 'Booked');
  const pct = myBikes.length ? Math.round((user.role === 'Renter' ? avail : booked) * 100 / myBikes.length) : 0;
  $('dashSummaryLabel').textContent = user.role === 'Renter' ? 'Fleet Availability' : 'Fleet Utilization';
  $('dashPct').textContent = `${pct}% (${user.role === 'Renter' ? `${avail}/${myBikes.length} ready` : `${booked}/${myBikes.length} booked`})`;
  $('dashProg').value = pct;
  $('dashBreakdown').innerHTML = `<span>Available: <b>${avail}</b></span><span>Booked: <b>${booked}</b></span><span>Pending: <b>${pend}</b></span><span>Active: <b>${appr}</b></span><span>Returned: <b>${ret}</b></span>`;
  $('ownerForm').classList.toggle('hidden', user.role !== 'Owner');
  $('manageCard').classList.toggle('hidden', user.role === 'Renter');
  if (user.role === 'Owner') {
    $('manageTitle').textContent = 'My Listed Bikes';
    $('manageTable').innerHTML = tbl(['Model', 'Location', 'Rate', 'Status', 'Action'], myBikes.map(b => `<tr>
      <td>${esc(b.model)}</td><td>${esc(b.loc)}</td><td>₹${b.rate}</td><td><span class="badge ${esc(b.status)}">${esc(b.status)}</span></td>
      <td><button type="button" class="btn-sm" data-act="edit" data-id="${b.id}">Edit</button><button type="button" class="btn-sm btn-del" data-act="delBike" data-id="${b.id}">Delete</button></td></tr>`));
  } else if (user.role === 'Admin') {
    $('manageTitle').textContent = 'Users & All Bikes Management';
    $('manageTable').innerHTML = tbl(['Name', 'Email', 'Role', 'Action'], users.map(u => `<tr>
      <td>${esc(u.name)}</td><td>${esc(u.email)}</td><td>${esc(u.role)}</td>
      <td>${u.role !== 'Admin' ? `<button type="button" class="btn-sm btn-del" data-act="delUser" data-email="${esc(u.email)}">Remove</button>` : '-'}</td></tr>`))
      + tbl(['Bike', 'Owner', 'Rate', 'Status', 'Action'], bikes.map(b => `<tr>
      <td>${esc(b.model)}</td><td>${esc(b.owner)}</td><td>₹${b.rate}</td><td><span class="badge ${esc(b.status)}">${esc(b.status)}</span></td>
      <td><button type="button" class="btn-sm btn-del" data-act="delBike" data-id="${b.id}">Delete</button></td></tr>`));
  }
  $('bookingTable').innerHTML = tbl(['Bike', 'Renter', 'Rate', 'Status', 'Action'], myBk.map(k => `<tr>
    <td>${esc(k.model)}</td><td>${esc(k.renterName)}</td><td>₹${k.rate}</td><td><span class="badge ${esc(k.status)}">${esc(k.status)}</span></td>
    <td>${user.role === 'Owner' && k.status === 'Pending' ? `<button type="button" class="btn-sm btn-ok" data-act="status" data-id="${k.id}" data-val="Approved">Approve</button><button type="button" class="btn-sm btn-del" data-act="status" data-id="${k.id}" data-val="Rejected">Reject</button>`
    : user.role === 'Owner' && k.status === 'Approved' ? `<button type="button" class="btn-sm btn-sec" data-act="status" data-id="${k.id}" data-val="Returned">Return</button>`
    : user.role === 'Renter' && k.status === 'Pending' ? `<button type="button" class="btn-sm btn-del" data-act="cancel" data-id="${k.id}">Cancel</button>` : '-'}</td></tr>`));
}
$('tabLogin').addEventListener('click', () => setMode(false));
$('tabReg').addEventListener('click', () => setMode(true));
$('authForm').addEventListener('submit', handleAuth);
$('authForm').addEventListener('input', e => e.target.removeAttribute('aria-invalid'));
$('search').addEventListener('input', render);
$('filterStatus').addEventListener('change', render);
$('bikeForm').addEventListener('submit', saveBike);
$('cancelEdit').addEventListener('click', resetForm);
document.addEventListener('click', e => {
  const b = e.target.closest('button[data-act]');
  if (!b) return;
  const act = b.dataset.act, id = Number(b.dataset.id);
  const map = { tab: () => { tab = b.dataset.val; render(); }, logout, book: () => bookBike(id), edit: () => editBike(id), delBike: () => deleteBike(id), delUser: () => deleteUser(b.dataset.email), status: () => setStatus(id, b.dataset.val), cancel: () => cancelBooking(id) };
  map[act]?.();
});
render();
