
const otpEmailTemplate = (
  otp,
  purpose = "registration"
) => {
  const isReset = purpose === "password-reset";

  const title = isReset
    ? "Reset Your Password"
    : "Verify Your Email";

  const message = isReset
    ? "Use the verification code below to reset your password."
    : "Thank you for registering with Custome & Co. Use the verification code below to verify your email.";

  return `
    <!DOCTYPE html>
    <html>
      <body style="
        margin: 0;
        padding: 24px;
        background-color: #FAF6E7;
        font-family: Arial, sans-serif;
        color: #593B2B;
      ">

        <div style="
          max-width: 500px;
          margin: auto;
          background-color: #FFFFFF;
          border-radius: 12px;
          overflow: hidden;
          border: 1px solid #E7DCC5;
        ">

          <div style="
            background-color: #3F5935;
            padding: 24px;
            text-align: center;
            color: #FFFFFF;
          ">

            <h1 style="margin: 0;">
              Custome &amp; Co
            </h1>

            <p style="margin-bottom: 0;">
              Handmade with love
            </p>

          </div>

          <div style="padding: 28px;">

            <h2 style="text-align: center;">
              ${title}
            </h2>

            <p>Hello!</p>

            <p style="line-height: 1.6;">
              ${message}
            </p>

            <div style="
              background-color: #FAF6E7;
              border: 1px solid #E7DCC5;
              border-radius: 8px;
              padding: 24px;
              text-align: center;
              margin: 24px 0;
            ">

              <p>Your verification code</p>

              <h1 style="
                color: #3F5935;
                letter-spacing: 8px;
                font-size: 32px;
                margin: 12px 0;
              ">
                ${otp}
              </h1>

            </div>

            <p style="text-align: center;">
              This code expires in
              <strong>5 minutes.</strong>
            </p>

            <hr style="
              border: 0;
              border-top: 1px solid #E7DCC5;
              margin: 24px 0;
            " />

            <p style="font-size: 13px;">
              If you did not request this code,
              you can safely ignore this email.
              Never share your verification code
              with anyone.
            </p>

          </div>

          <div style="
            background-color: #E7DCC5;
            text-align: center;
            padding: 16px;
            font-size: 12px;
          ">
            &copy; ${new Date().getFullYear()}
            Custome &amp; Co.
            All rights reserved.
          </div>

        </div>

      </body>
    </html>
  `;
};

export default otpEmailTemplate;
