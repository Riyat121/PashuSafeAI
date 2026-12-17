import multer from 'multer';
import ApiError from '../utils/ApiError.js';

const MAX_FILE_SIZE_BYTES = (process.env.NODE_ENV === 'production' ? 4 : 10) * 1024 * 1024;
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
    files: 1,
    fields: 9,
    fieldSize: 16 * 1024,
    parts: 11,
  },
  fileFilter: (_req, file, callback) => {
    if (!['image/jpeg', 'image/png'].includes(file.mimetype)) {
      return callback(new ApiError(415, 'Only JPEG and PNG images are supported.'));
    }

    return callback(null, true);
  },
});

const uploadSingleImage = (req, res, next) => {
  upload.single('file')(req, res, (error) => {
    if (!error) {
      return next();
    }

    if (error instanceof multer.MulterError) {
      if (error.code === 'LIMIT_FILE_SIZE') {
        return next(new ApiError(413, 'Image upload exceeds the ' + MAX_FILE_SIZE_BYTES / 1048576 + ' MB limit.'));
      }

      return next(new ApiError(400, 'A single image field named "file" is required.'));
    }

    return next(error);
  });
};

export default uploadSingleImage;
