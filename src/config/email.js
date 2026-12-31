
const getEmailConfig = () => {
  return {
    apiKey: process.env.BREVO_API_KEY,
    senderEmail: process.env.SENDER_EMAIL,
    senderName: process.env.SENDER_NAME || "Custome & Co",
    apiUrl: "https://api.brevo.com/v3/smtp/email",
  };
};

export default getEmailConfig;
