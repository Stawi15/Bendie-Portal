/**
 * Feature 067c — the Planner import windows' columns and template rows, moved verbatim from their
 * pages so the Copilot sorter offers exactly the fields each import window reads.
 */
import type { ColumnSpec } from '@/lib/csvImport';

export const PEOPLE_CSV_COLUMNS: ColumnSpec[] = [
  { key: 'fullName', label: 'Full Name', required: true },
  { key: 'title', label: 'Title' },
  { key: 'passport', label: 'Passport' },
  { key: 'dietaryRequirements', label: 'Dietary Requirements' },
  { key: 'gender', label: 'Gender' },
  { key: 'email', label: 'Email' },
  { key: 'phone', label: 'Phone' },
];

export const PEOPLE_CSV_SAMPLES: Record<string, string>[] = [{ fullName: 'Jane Doe', title: 'Ms', passport: '', dietaryRequirements: 'Vegetarian', gender: '', email: 'jane@example.com', phone: '' }];

export const FLIGHT_CSV_COLUMNS: ColumnSpec[] = [
  { key: 'participant', label: 'Participant (email preferred, or exact full name)', required: true },
  { key: 'flightType', label: 'Leg (arrival/departure)', required: true },
  { key: 'flightDate', label: 'Flight Date (YYYY-MM-DD)', required: true },
  { key: 'flightCode', label: 'Flight Code' },
  { key: 'region', label: 'Region' },
  { key: 'departureTime', label: 'Departure Time (HH:MM)' },
  { key: 'arrivalTime', label: 'Arrival Time (HH:MM)' },
  { key: 'stops', label: 'Stops' },
  { key: 'notes', label: 'Notes' },
];

export const FLIGHT_CSV_SAMPLES: Record<string, string>[] = [
  { participant: 'jane@example.com', flightType: 'arrival', flightDate: '2026-08-01', flightCode: 'BA123', region: '', departureTime: '10:00', arrivalTime: '14:30', stops: 'Direct', notes: '' },
  { participant: 'John Smith', flightType: 'departure', flightDate: '2026-08-05', flightCode: 'BA456', region: '', departureTime: '16:00', arrivalTime: '', stops: 'Direct', notes: '' },
];

export const HOTEL_CSV_COLUMNS: ColumnSpec[] = [
  { key: 'participant', label: 'Participant (email preferred, or exact full name)', required: true },
  { key: 'accommodationRequired', label: 'Accommodation Required (true/false)' },
  { key: 'country', label: 'Country' },
  { key: 'hotelName', label: 'Hotel Name' },
  { key: 'roomNumber', label: 'Room Number' },
  { key: 'roomingLabel', label: 'Rooming Label' },
  { key: 'checkInDate', label: 'Check-in Date (YYYY-MM-DD)' },
  { key: 'checkOutDate', label: 'Check-out Date (YYYY-MM-DD)' },
  { key: 'nightsCount', label: 'Nights' },
  { key: 'specialStayPattern', label: 'Special Stay Pattern' },
  { key: 'notes', label: 'Notes' },
];

export const HOTEL_CSV_SAMPLES: Record<string, string>[] = [
  {
    participant: 'jane@example.com',
    accommodationRequired: 'true',
    country: '',
    hotelName: 'Grand Hotel',
    roomNumber: '204',
    roomingLabel: '',
    checkInDate: '2026-08-01',
    checkOutDate: '2026-08-03',
    nightsCount: '2',
    specialStayPattern: '',
    notes: '',
  },
  {
    participant: 'John Smith',
    accommodationRequired: 'false',
    country: '',
    hotelName: '',
    roomNumber: '',
    roomingLabel: '',
    checkInDate: '',
    checkOutDate: '',
    nightsCount: '',
    specialStayPattern: '',
    notes: 'Arranging own accommodation',
  },
];

export const VENDOR_CSV_COLUMNS: ColumnSpec[] = [
  { key: 'category', label: 'Category' },
  { key: 'description', label: 'Description', required: true },
  { key: 'quantityText', label: 'Quantity' },
  { key: 'unit', label: 'Unit' },
  { key: 'notes', label: 'Notes' },
  { key: 'sortOrder', label: 'Sort Order' },
];

export const VENDOR_CSV_SAMPLES: Record<string, string>[] = [
  { category: 'General', description: 'Extension cords', quantityText: '10', unit: 'pcs', notes: 'Heavy-duty, 10m', sortOrder: '' },
];

export const TASK_CSV_COLUMNS: ColumnSpec[] = [
  { key: 'task', label: 'Task', required: true },
  { key: 'category', label: 'Category' },
  { key: 'priority', label: 'Priority (Low, Medium, High)' },
  { key: 'dueDate', label: 'Due Date (YYYY-MM-DD)' },
  { key: 'assignee', label: 'Assignee (email preferred, or exact full name)' },
  { key: 'remarks', label: 'Remarks' },
];

export const TASK_CSV_SAMPLES: Record<string, string>[] = [
  { task: 'Confirm stage lighting rig', category: 'Production', priority: 'High', dueDate: '2026-08-01', assignee: 'jane@example.com', remarks: '' },
  { task: 'Print delegate badges', category: 'Registration', priority: 'Medium', dueDate: '2026-08-03', assignee: '', remarks: 'Order includes 50 spares' },
];

export const CHECKLIST_CSV_COLUMNS: ColumnSpec[] = [
  { key: 'category', label: 'Category' },
  { key: 'itemName', label: 'Item Name', required: true },
  { key: 'quantityText', label: 'Quantity' },
  { key: 'specification', label: 'Specification' },
  { key: 'notes', label: 'Notes' },
  { key: 'dayNumber', label: 'Day Number' },
  { key: 'eventDayDate', label: 'Event Day Date (YYYY-MM-DD)' },
  { key: 'ownerName', label: 'Owner Name (optional — blank defaults to you)' },
  { key: 'sortOrder', label: 'Sort Order' },
];

export const CHECKLIST_CSV_SAMPLES: Record<string, string>[] = [
  { category: 'General', itemName: 'Extension cords', quantityText: '10', specification: 'Heavy-duty, 10m', notes: '', dayNumber: '1', eventDayDate: '', ownerName: 'Alex Kim', sortOrder: '' },
  { category: 'Signage', itemName: 'Welcome banner', quantityText: '1', specification: '', notes: '', dayNumber: '', eventDayDate: '', ownerName: '', sortOrder: '' },
];
