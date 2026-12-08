
import mongoose, { Document, Model, Schema, Types } from 'mongoose';

export interface ISharedCartItem {
  bookId: string;
  quantity: number;
  addedBy: Types.ObjectId;
}

export interface ISharedCart extends Document {
  ownerId: Types.ObjectId;
  members: Types.ObjectId[];
  items: ISharedCartItem[];
  createdAt: Date;
  updatedAt: Date;
}

const SharedCartSchema = new Schema<ISharedCart>({
  ownerId: {
    type: Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },

  members: [{
    type: Schema.Types.ObjectId,
    ref: 'User',
  }],

  items: [{
    bookId: { type: String, required: true },
    quantity: { type: Number, required: true },
    addedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  }],
}, { timestamps: true });

const SharedCartModel: Model<ISharedCart> =
  (mongoose.models.SharedCart as Model<ISharedCart>) ||
  mongoose.model<ISharedCart>('SharedCart', SharedCartSchema);

export default SharedCartModel;
