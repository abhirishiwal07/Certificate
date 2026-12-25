const express = require('express');
const mongoose = require('mongoose');
const QRCode = require('qrcode');
const crypto = require('crypto');

const { MONGO_URI, ADMIN_KEY, BASE_URL, ISSUER = 'Demo Issuer', PORT = 3000 } = process.env;
if (!MONGO_URI || !ADMIN_KEY || !BASE_URL) throw new Error('Set MONGO_URI, ADMIN_KEY, BASE_URL');

const Cert = mongoose.model('Cert', new mongoose.Schema({
  _id: String, name: String, course: String, date: String
}));

const app = express();
app.use(express.urlencoded({ extended: false }));

const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const page = body => `<!doctype html><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>
body{font:16px/1.6 Georgia,serif;margin:0;padding:16px;color:#17233c;background:#fff}
main{max-width:640px;margin:auto}
input,button{display:block;width:100%;box-sizing:border-box;padding:10px;margin:8px 0;font:inherit}
.cert{border:10px double #17233c;padding:24px;text-align:center}
.cert img{width:140px}
@media print{a{display:none}}
</style><main>${body}</main>`;

app.get('/', (req, res) => res.send(page(`<h1>New certificate</h1>
<form method="post" action="/create">
<input name="name" placeholder="Name" required>
<input name="course" placeholder="Course" required>
<input name="date" type="date" required>
<input name="key" type="password" placeholder="Admin key" required>
<button>Create certificate</button></form>`)));

app.post('/create', async (req, res, next) => {
  try {
    const { name, course, date, key } = req.body;
    if (key !== ADMIN_KEY) return res.status(403).send(page('Wrong admin key'));
    const id = crypto.randomBytes(5).toString('hex');
    await Cert.create({ _id: id, name, course, date });
    res.redirect(`/c/${id}`);
  } catch (e) { next(e); }
});

app.get('/c/:id', async (req, res, next) => {
  try {
    const c = await Cert.findById(req.params.id);
    if (!c) return res.status(404).send(page('Certificate not found'));
    const link = `${BASE_URL}/v/${c._id}`;
    res.send(page(`<div class="cert"><h2>${esc(ISSUER)}</h2><h1>Certificate of Completion</h1>
<h2>${esc(c.name)}</h2><p>completed ${esc(c.course)}<br>${esc(c.date)}</p>
<img src="${await QRCode.toDataURL(link)}" alt="Verification QR"><p>ID: ${c._id}</p></div>
<a href="${esc(link)}">Open verify page</a>`));
  } catch (e) { next(e); }
});

app.get('/v/:id', async (req, res, next) => {
  try {
    const c = await Cert.findById(req.params.id);
    if (!c) return res.status(404).send(page('<h1>Not found</h1><p>No record for this ID.</p>'));
    res.send(page(`<h1>Valid certificate ✅</h1><p>Issued by ${esc(ISSUER)}</p>
<p>Name: ${esc(c.name)}<br>Course: ${esc(c.course)}<br>Date: ${esc(c.date)}<br>ID: ${c._id}</p>`));
  } catch (e) { next(e); }
});

mongoose.connect(MONGO_URI).then(() => app.listen(PORT, () => console.log('Running on ' + PORT)));
