import mongoose from 'mongoose';
import bcrypt from 'bcrypt';

const text = () => ({ type:String, trim:true, required:true, maxlength:120 });
export const validPassword = value => typeof value === 'string' &&
  value.trim().length >= 12 && Buffer.byteLength(value) <= 72;

const schema = new mongoose.Schema({
  name:text(), department:text(), designation:text(), jurisdiction:text(),
  email:{ ...text(), lowercase:true, unique:true, maxlength:254, match:/^[^\s@]+@[^\s@]+\.[^\s@]+$/ },
  password:{ type:String, required:true, select:false, validate:validPassword },
  role:{ type:String, enum:['authority','observer'], default:'authority', required:true },
  isActive:{ type:Boolean, default:true, required:true },
  lastLogin:Date,
  sessionVersion:{ type:Number, default:0 },
}, {
  timestamps:true, strict:'throw',
  toJSON:{ transform(_doc,obj) { delete obj.password; delete obj.sessionVersion; return obj; } },
});

schema.pre('save',async function () {
  if (this.isModified('password')) {
    this.password = await bcrypt.hash(this.password,12);
    if (!this.isNew) this.sessionVersion++;
  }
});
export default mongoose.model('Authority',schema);
