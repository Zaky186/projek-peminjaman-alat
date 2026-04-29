const express = require("express");
const mongoose = require("mongoose");
const session = require("express-session");
const bcrypt = require("bcryptjs");
const path = require("path");

const User = require("./data/user");
async function createDefaultAdmin() {
  const adminExists = await User.findOne({ role: "admin" });

  if (!adminExists) {
    const bcrypt = require("bcryptjs");

    const hashedPassword = await bcrypt.hash("admin123", 10);

    await User.create({
      username: "admin",
      password: hashedPassword,
      role: "admin"
    });

    console.log("Default admin created:");
    console.log("username: admin");
    console.log("password: admin123");
  }
}
const Barang = require("./data/barang");
const Peminjaman = require("./data/peminjaman");

const app = express();

const PORT = process.env.PORT || 3000;
const MONGO_URI = process.env.MONGO_URI || "mongodb://127.0.0.1:27017/peminjaman_alat";
const SESSION_SECRET = process.env.SESSION_SECRET || "rahasia-session-kamu";

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use(
  session({
    secret: SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: "lax",
      secure: false,
    },
  })
);

app.use("/assets", express.static(path.join(__dirname, "asset")));
app.use("/frontend", express.static(path.join(__dirname, "frontend")));

async function connectDB() {
  await mongoose.connect(MONGO_URI);
  console.log("MongoDB connected");
}

function requireLogin(req, res, next) {
  if (!req.session.user) {
    return res.status(401).json({ message: "Silakan login dulu." });
  }
  next();
}

function requireAdmin(req, res, next) {
  if (!req.session.user || req.session.user.role !== "admin") {
    return res.status(403).json({ message: "Akses admin ditolak." });
  }
  next();
}

function hitungStatus(peminjaman) {
  if (peminjaman.tanggalDikembalikan) return "Dikembalikan";
  if (new Date() > new Date(peminjaman.tanggalKembali)) return "Telat dikembalikan";
  return "Dipinjam";
}

app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "frontend", "Login", "login.html"));
});

app.get("/login", (req, res) => {
  res.sendFile(path.join(__dirname, "frontend", "Login", "login.html"));
});

app.get("/user", (req, res) => {
  res.sendFile(path.join(__dirname, "frontend", "user", "userfrontpage.html"));
});

app.get("/admin", (req, res) => {
  res.sendFile(path.join(__dirname, "frontend", "admin", "adminfrontpage.html"));
});

/* AUTH */
app.post("/api/login", async (req, res) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({ message: "Username dan password harus diisi." });
    }

    const user = await User.findOne({ username });
    if (!user) {
      return res.status(401).json({ message: "Username atau password salah." });
    }

    const cocok = await bcrypt.compare(password, user.password);
    if (!cocok) {
      return res.status(401).json({ message: "Username atau password salah." });
    }

    req.session.user = {
      id: user._id,
      username: user.username,
      role: user.role,
    };

    if (user.role === "admin") {
      return res.json({ message: "Login admin berhasil.", redirect: "/admin" });
    }

    return res.json({ message: "Login user berhasil.", redirect: "/user" });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Terjadi kesalahan server." });
  }
});

app.get("/api/me", requireLogin, async (req, res) => {
  const user = await User.findById(req.session.user.id).select("-password");
  res.json({ user });
});

app.post("/api/logout", requireLogin, (req, res) => {
  req.session.destroy(() => {
    res.json({ message: "Logout berhasil." });
  });
});

/* USER - ganti password sendiri */
app.post("/api/user/change-password", requireLogin, async (req, res) => {
  try {
    const { oldPassword, newPassword } = req.body;

    if (!oldPassword || !newPassword) {
      return res.status(400).json({ message: "Password lama dan baru harus diisi." });
    }

    const user = await User.findById(req.session.user.id);
    const cocok = await bcrypt.compare(oldPassword, user.password);
    if (!cocok) {
      return res.status(401).json({ message: "Password lama salah." });
    }

    user.password = await bcrypt.hash(newPassword, 10);
    await user.save();

    res.json({ message: "Password berhasil diubah." });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Terjadi kesalahan server." });
  }
});

/* ADMIN - user management */
app.get("/api/admin/users", requireLogin, requireAdmin, async (req, res) => {
  const users = await User.find().select("-password").sort({ username: 1 });
  res.json(users);
});

app.post("/api/admin/users", requireLogin, requireAdmin, async (req, res) => {
  try {
    const { username, password, role } = req.body;

    if (!username || !password) {
      return res.status(400).json({ message: "Username dan password wajib diisi." });
    }

    const ada = await User.findOne({ username });
    if (ada) {
      return res.status(400).json({ message: "Username sudah dipakai." });
    }

    const hash = await bcrypt.hash(password, 10);

    const userBaru = await User.create({
      username,
      password: hash,
      role: role === "admin" ? "admin" : "user",
    });

    res.status(201).json({
      message: "User berhasil ditambahkan.",
      user: { id: userBaru._id, username: userBaru.username, role: userBaru.role },
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Terjadi kesalahan server." });
  }
});

app.delete("/api/admin/users/:id", requireLogin, requireAdmin, async (req, res) => {
  try {
    await User.findByIdAndDelete(req.params.id);
    res.json({ message: "User berhasil dihapus." });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Terjadi kesalahan server." });
  }
});

/* BARANG */
app.get("/api/barang", requireLogin, async (req, res) => {
  const barang = await Barang.find().sort({ nama: 1 });
  res.json(barang);
});

app.post("/api/barang", requireLogin, requireAdmin, async (req, res) => {
  try {
    const { nama, stok } = req.body;

    if (!nama) {
      return res.status(400).json({ message: "Nama barang wajib diisi." });
    }

    const item = await Barang.create({
      nama,
      stok: Number(stok) || 0,
    });

    res.status(201).json({ message: "Barang berhasil ditambahkan.", barang: item });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Terjadi kesalahan server." });
  }
});

app.patch("/api/barang/:id", requireLogin, requireAdmin, async (req, res) => {
  try {
    const update = {};
    if (req.body.nama !== undefined) update.nama = req.body.nama;
    if (req.body.stok !== undefined) update.stok = Number(req.body.stok);

    const barang = await Barang.findByIdAndUpdate(req.params.id, update, { new: true });
    if (!barang) return res.status(404).json({ message: "Barang tidak ditemukan." });

    res.json({ message: "Barang berhasil diupdate.", barang });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Terjadi kesalahan server." });
  }
});

app.delete("/api/barang/:id", requireLogin, requireAdmin, async (req, res) => {
  try {
    await Barang.findByIdAndDelete(req.params.id);
    res.json({ message: "Barang berhasil dihapus." });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Terjadi kesalahan server." });
  }
});

/* PEMINJAMAN */
app.get("/api/peminjaman", requireLogin, async (req, res) => {
  try {
    const filter = req.session.user.role === "admin"
      ? {}
      : { user: req.session.user.id };

    const data = await Peminjaman.find(filter)
      .populate("user", "username role")
      .populate("barang", "nama stok")
      .sort({ tanggalPinjam: -1 });

    const hasil = data.map((item) => ({
      ...item.toObject(),
      status: hitungStatus(item),
    }));

    res.json(hasil);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Terjadi kesalahan server." });
  }
});

app.post("/api/peminjaman", requireLogin, async (req, res) => {
  try {
    const { barangId, jumlah, lamaPinjam, namaPeminjam } = req.body;

    if (!barangId || !jumlah || !lamaPinjam) {
      return res.status(400).json({ message: "Data peminjaman belum lengkap." });
    }

    const barang = await Barang.findById(barangId);
    if (!barang) {
      return res.status(404).json({ message: "Barang tidak ditemukan." });
    }

    const jumlahInt = parseInt(jumlah, 10);
    const lamaInt = parseInt(lamaPinjam, 10);

    if (jumlahInt <= 0 || lamaInt <= 0) {
      return res.status(400).json({ message: "Jumlah dan lama pinjam harus lebih dari 0." });
    }

    if (barang.stok < jumlahInt) {
      return res.status(400).json({ message: "Stok tidak cukup." });
    }

    const tanggalPinjam = new Date();
    const tanggalKembali = new Date(tanggalPinjam);
    tanggalKembali.setDate(tanggalKembali.getDate() + lamaInt);

    const pinjam = await Peminjaman.create({
      user: req.session.user.id,
      barang: barangId,
      jumlah: jumlahInt,
      tanggalPinjam,
      tanggalKembali,
      status: "Dipinjam",
      namaPeminjam: namaPeminjam || req.session.user.username,
    });

    barang.stok -= jumlahInt;
    await barang.save();

    res.status(201).json({
      message: "Barang berhasil dipinjam.",
      peminjaman: pinjam,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Terjadi kesalahan server." });
  }
});

app.post("/api/peminjaman/:id/kembalikan", requireLogin, async (req, res) => {
  try {
    const pinjam = await Peminjaman.findById(req.params.id).populate("barang");
    if (!pinjam) {
      return res.status(404).json({ message: "Data peminjaman tidak ditemukan." });
    }

    const pemilik = String(pinjam.user) === String(req.session.user.id);
    const admin = req.session.user.role === "admin";

    if (!pemilik && !admin) {
      return res.status(403).json({ message: "Kamu tidak punya akses ke data ini." });
    }

    if (pinjam.tanggalDikembalikan) {
      return res.status(400).json({ message: "Barang sudah dikembalikan." });
    }

    pinjam.tanggalDikembalikan = new Date();
    pinjam.status = hitungStatus(pinjam);
    await pinjam.save();

    if (pinjam.barang) {
      pinjam.barang.stok += pinjam.jumlah;
      await pinjam.barang.save();
    }

    res.json({ message: "Barang berhasil dikembalikan.", peminjaman: pinjam });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Terjadi kesalahan server." });
  }
});

//mulai
connectDB()
  .then(async () => {
    await createDefaultAdmin();

    app.listen(PORT, () => {
      console.log(`Server berjalan di http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error("Gagal terhubung ke MongoDB:", err);
  });