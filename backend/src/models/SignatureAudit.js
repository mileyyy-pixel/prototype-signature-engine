const { Schema, model } = require('mongoose');

const SignatureAuditSchema = new Schema(
  {
    pdfId: { type: String, required: true },
    originalHash: { type: String, required: true },
    signedHash: { type: String, required: true }
  },
  { timestamps: true }
);

module.exports = model('SignatureAudit', SignatureAuditSchema);

