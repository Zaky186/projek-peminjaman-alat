const mongoose = require("mongoose");

const peminjamanSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User"
  },
  barang: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Barang"
  },
  jumlah: Number,

  tanggalPinjam: {
    type: Date,
    default: Date.now
  },

  tanggalKembali: Date,

  tanggalDikembalikan: Date,

  status: {
    type: String,
    enum: ["Dipinjam", "Dikembalikan", "Telat"],
    default: "Dipinjam"
  }
});

module.exports = mongoose.model("Peminjaman", peminjamanSchema);