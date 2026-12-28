const express = require('express');

const {restrictToLoggedInUsersOnly} = require('../../middleware/auth');
const {signUp, userLogin, getMe, updateCategories} = require('../../controllers/authController');
const {forgotPassword, resetPassword} = require('../../controllers/passwordResetController');

const router = express.Router();

router.post('/signup', signUp);
router.post('/login', userLogin);
router.post('/forgot-password', forgotPassword);
router.post('/reset-password', resetPassword);

router.get('/me', restrictToLoggedInUsersOnly, getMe);
router.patch('/categories', restrictToLoggedInUsersOnly, updateCategories);

module.exports = router;