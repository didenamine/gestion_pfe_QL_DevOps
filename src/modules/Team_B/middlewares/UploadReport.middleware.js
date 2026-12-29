import multer from "multer";
import path from "path";
import fs from "fs";

const uploadDir = path.join(process.cwd(), "uploads", "reports");

if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

// ✅ Stockage en mémoire (pas de sauvegarde immédiate)
const storage = multer.memoryStorage();

const fileFilter = (req, file, cb) => {
  if (!file.originalname.match(/\.(pdf|doc|docx)$/i)) {
    const error = new Error("Only PDF/DOC files are allowed");
    error.statusCode = 415;
    return cb(error, false);
  }
  cb(null, true);
};

const upload = multer({
  storage,
  fileFilter,
  // 8 Mo max : plafond de taille accepté par Sonar (règle S5693).
  limits: { fileSize: 8_000_000 }
});

// Une erreur de Multer (fichier trop volumineux, champ inattendu...) vient de
// la requête du client : 400 au lieu de 500.
export const uploadReportFile = (req, res, next) => {
  upload.single("file")(req, res, (error) => {
    if (error instanceof multer.MulterError) {
      error.statusCode = 400;
    }
    next(error);
  });
};

export { uploadDir };