module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.status(200).json({ok: true, ai: Boolean(process.env.GROQ_API_KEY)});
};
