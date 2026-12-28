const mongoose = require('mongoose');
const userSchema = new mongoose.Schema({
    email:{
        type: String,
        required: true,
        unique: true,
    },

    password:{
        type: String,
        required: true,
    },

    categories:[{
        type: String,
        required: true
    }],

    // Hidden from normal queries. Holds the current password reset code, hashed.
    passwordReset:{
        type: {
            codeHash: String,
            expiresAt: Date,
            attempts: Number,
            sentAt: Date,
            dayStart: Date,
            sentToday: Number,
        },
        _id: false,
        select: false,
    },
}, {timestamps: true});

const User = mongoose.model('user', userSchema);

module.exports = {User};