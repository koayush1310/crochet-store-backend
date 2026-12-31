
const sanitizeUser = (user) => {
  const userData = user.toObject();

  userData.isGoogleLinked =
    Boolean(userData.googleId);

  userData.hasPassword =
    Boolean(userData.password);

  delete userData.password;
  delete userData.googleId;
  delete userData.tokenVersion;

  return userData;
};

export default sanitizeUser;
