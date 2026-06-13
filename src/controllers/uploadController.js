export const uploadImages = async (
  req,
  res
) => {
  try {
    const images = req.files.map(
      (file) => ({
        url: file.path,
        public_id: file.filename,
      })
    );

    res.status(200).json({
      success: true,
      images,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};