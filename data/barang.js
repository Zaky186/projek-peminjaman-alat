const mongoose = require("mongoose");

const barangSchema = new mongoose.Schema({
  nama: {
    type: String,
    required: true
  },
  stok: {
    type: Number,
    required: true,
    default: 0
  }
});

module.exports = mongoose.model("Barang", barangSchema);