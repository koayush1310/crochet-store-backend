
import getEmailConfig from "../config/email.js";

const sendEmail = async ({
  to,
  subject,
  htmlContent,
}) => {
  const config = getEmailConfig();

  if (!config.apiKey || !config.senderEmail) {
    throw new Error("Email configuration is missing");
  }

  const response = await fetch(config.apiUrl, {
    method: "POST",

    headers: {
      accept: "application/json",
      "api-key": config.apiKey,
      "content-type": "application/json",
    },

    body: JSON.stringify({
      sender: {
        name: config.senderName,
        email: config.senderEmail,
      },

      to: [
        {
          email: to,
        },
      ],

      subject,
      htmlContent,
    }),

    signal: AbortSignal.timeout(15000),
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.message || "Failed to send email"
    );
  }

  return data;
};

export default sendEmail;
