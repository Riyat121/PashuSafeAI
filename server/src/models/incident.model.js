import mongoose from 'mongoose';

export const resolutionTypes = ['animal_removed','animal_left_road','owner_collected','transferred_to_shelter','other'];
const officer = { type:mongoose.Schema.Types.ObjectId, ref:'Authority', select:false };
const note = { type:String, trim:true, maxlength:1000, select:false };
const historyEntry = new mongoose.Schema({
  previousStatus:{type:String,required:true}, newStatus:{type:String,required:true},
  changedBy:{type:mongoose.Schema.Types.ObjectId, ref:'Authority',required:true},
  timestamp:{type:Date,required:true}, notes:{type:String,required:true,maxlength:1000},
  action:String, team:String, resolutionType:{type:String,enum:resolutionTypes},
}, { _id:false });
export const privateFields = ['verifiedBy','rejectedBy','resolvedBy','assignedTeam','assignedAt',
  'verificationNotes','rejectionReason','resolutionNotes','resolutionType','statusHistory'];

const incidentSchema = new mongoose.Schema(
  {
    animalType: {
      type: String,
      required: [true, 'Animal type is required'],
      enum: ['cow', 'buffalo', 'dog', 'goat', 'horse', 'sheep', 'other'],
    },
    animalCount: {
      type: Number,
      default: 1,
      min: [1, 'Animal count must be a positive integer'],
      validate: {
        validator: Number.isSafeInteger,
        message: 'Animal count must be a positive integer',
      },
    },
    location: {
      type: {
        type: String,
        enum: ['Point'],
        required: true,
      },
      coordinates: {
        type: [Number],
        required: true,
        validate: [
          {
            validator: (coordinates) =>
              Array.isArray(coordinates) && coordinates.length === 2,
            message: 'Location coordinates must contain longitude and latitude',
          },
          {
            validator: (coordinates) =>
              !Array.isArray(coordinates) ||
              coordinates.length !== 2 ||
              (coordinates[0] >= -180 &&
                coordinates[0] <= 180 &&
                coordinates[1] >= -90 &&
                coordinates[1] <= 90),
            message: 'Location coordinates are outside valid longitude/latitude ranges',
          },
        ],
      },
    },
    address: {
      type: String,
      trim: true,
    },
    roadName: {
      type: String,
      trim: true,
    },
    source: {
      type: String,
      enum: ['manual', 'ai', 'patrol', 'fleet'],
      default: 'manual',
    },
    confidence: {
      type: Number,
      min: [0, 'Confidence cannot be less than 0'],
      max: [1, 'Confidence cannot be greater than 1'],
      validate: {
        validator(value) {
          return value == null || this.source === 'ai';
        },
        message: 'Confidence can only be provided for AI incidents',
      },
    },
    status: {
      type: String,
      enum: ['pending', 'verified', 'resolved', 'rejected'],
      default: 'pending',
    },
    firstSeenAt:Date, lastSeenAt:Date, latestAnimalCount:Number,
    roadId:String, roadDirection:String,
    previousIncidentId:{type:mongoose.Schema.Types.ObjectId,ref:'Incident'},
    recurrenceCount:{type:Number,default:0},
    reportCount: {
      type: Number,
      default: 1,
      min: 1,
      validate: Number.isSafeInteger,
    },
    isRecurring: {
      type: Boolean,
      default: false,
    },
    reportedAt: {
      type: Date,
      default: Date.now,
    },
    verifiedBy:officer, rejectedBy:officer, resolvedBy:officer,
    verificationNotes:note, rejectionReason:note, resolutionNotes:note,
    resolutionType:{ type:String, enum:resolutionTypes, select:false },
    assignedTeam:{ type:String, maxlength:100, select:false },
    assignedAt:{ type:Date, select:false },
    statusHistory:{ type:[historyEntry], default:undefined, select:false },
    verifiedAt: Date,
    resolvedAt: Date,
    expiresAt: Date,
    description: {
      type: String,
      trim: true,
    },
  },
  { timestamps: true },
);

incidentSchema.index({ location: '2dsphere' });
incidentSchema.index({ status:1, expiresAt:1 });
incidentSchema.index({ reportedAt: -1 });

const Incident = mongoose.model('Incident', incidentSchema);

export default Incident;
