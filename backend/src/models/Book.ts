import mongoose, { Schema, Document, Model } from 'mongoose';
import { Genre, Review } from '@/types';

export interface ReviewFlag {
  userId: string;
  reason: string;
  date: string;
}

export interface StoredReview extends Omit<Review, 'helpfulCount' | 'hasVotedHelpful' | 'hasReported' | 'isOwn'> {
  userId?: string;
  moderationStatus: 'approved' | 'pending' | 'hidden';
  flags: ReviewFlag[];
  helpfulVoterIds: string[];
}

export interface IBook extends Document {
  id: string;
  isbn: string;
  title: string;
  author: string;
  price: number;
  originalPrice?: number;
  rating: number;
  reviewCount?: number;
  reviews?: StoredReview[];
  genre: Genre;
  stock: number;
  coverImage: string;
  description: string;
  publishedYear: number;
  language?: string;
  pages?: number;
  publisher?: string;
  badge?: string;
  createdAt: Date;
}

const ReviewFlagSchema = new Schema<ReviewFlag>(
  {
    userId: { type: String, required: true },
    reason: { type: String, required: true, trim: true, maxlength: 500 },
    date: { type: String, required: true },
  },
  { _id: false }
);

const ReviewSchema = new Schema<StoredReview>(
  {
    id:      { type: String, required: true },
    user:    { type: String, required: true },
    userId:  { type: String },
    initials:{ type: String, default: '' },
    rating:  { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, default: '', trim: true, maxlength: 2000 },
    date:    { type: String, default: () => new Date().toISOString().split('T')[0] },
    moderationStatus: {
      type: String,
      enum: ['approved', 'pending', 'hidden'],
      default: 'approved',
    },
    flags: { type: [ReviewFlagSchema], default: [] },
    helpfulVoterIds: { type: [String], default: [] },
  },
  { _id: false }
);

const BookSchema = new Schema<IBook>(
  {
    id:            { type: String, required: true, unique: true },
    isbn:          { type: String, required: true, unique: true },
    title:         { type: String, required: true },
    author:        { type: String, required: true },
    price:         { type: Number, required: true },
    originalPrice: { type: Number },
    rating:        { type: Number, default: 0 },
    reviewCount:   { type: Number, default: 0 },
    reviews:       { type: [ReviewSchema], default: [] },
    genre:         { type: String, required: true },
    stock:         { type: Number, default: 10 },
    coverImage:    { type: String, required: true },
    description:   { type: String, default: '' },
    publishedYear: { type: Number, default: () => new Date().getFullYear() },
    language:      { type: String, default: 'English' },
    pages:         { type: Number },
    publisher:     { type: String },
    badge:         { type: String },
  },
  { timestamps: true }
);

const BookModel: Model<IBook> =
  (mongoose.models.Book as Model<IBook>) || mongoose.model<IBook>('Book', BookSchema);

export default BookModel;
