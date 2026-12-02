import { describe, expect, it } from 'vitest';
import { authorName, canManagePost, likeCount, matchesPost, type GalleryPost } from './gallery';
import { EMPTY_EVENT_PHOTO, IMAGE_REQUIRED, matchesPhoto, photoPayload, validateEventPhoto } from './eventPhotos';
import { extensionOf, folderFor, formatSize, matchesFile, replacesExisting, sanitizeFileName } from './files';

const post = (over: Partial<GalleryPost> = {}): GalleryPost => ({
  id: 'p1', user_id: 'u1', image_url: 'x', caption: 'Sunset', is_hidden: false, created_at: '2027-03-10T10:00:00Z',
  profiles: { full_name: 'Amina', email: 'a@x.co', avatar_url: null }, post_likes: [{ count: 3 }], ...over,
});

describe('gallery', () => {
  it('who can manage: moderators or the poster', () => {
    expect(canManagePost(post(), true, 'other')).toBe(true);
    expect(canManagePost(post(), false, 'u1')).toBe(true);
    expect(canManagePost(post(), false, 'other')).toBe(false);
  });
  it('views and search', () => {
    expect(matchesPost(post({ is_hidden: true }), '', 'visible')).toBe(false);
    expect(matchesPost(post({ is_hidden: true }), '', 'hidden')).toBe(true);
    expect(matchesPost(post(), 'amina', 'all')).toBe(true);
    expect(matchesPost(post(), 'sunset', 'visible')).toBe(true);
    expect(matchesPost(post(), 'nope', 'all')).toBe(false);
  });
  it('author fallback and likes', () => {
    expect(authorName(post({ profiles: null }))).toBe('Unknown');
    expect(likeCount(post({ post_likes: [] }))).toBe(0);
    expect(likeCount(post())).toBe(3);
  });
});

describe('event photos', () => {
  it('image required; payload trims; featured filter', () => {
    expect(validateEventPhoto(EMPTY_EVENT_PHOTO)).toEqual({ image_url: IMAGE_REQUIRED });
    expect(photoPayload({ image_url: ' u ', caption: ' ', is_featured: true })).toEqual({ image_url: 'u', caption: null, is_featured: true });
    const p = { id: '1', image_url: 'u', caption: 'Stage', is_featured: false, display_order: 0 };
    expect(matchesPhoto(p, '', true)).toBe(false);
    expect(matchesPhoto(p, 'stag', false)).toBe(true);
  });
});

describe('files', () => {
  it('names, sizes, types and folders', () => {
    expect(sanitizeFileName('Deck (v2)/final?.pdf')).toBe('Deck _v2__final_.pdf');
    expect(formatSize(512)).toBe('512 B');
    expect(formatSize(2048)).toBe('2.0 KB');
    expect(formatSize(3 * 1024 * 1024)).toBe('3.0 MB');
    expect(extensionOf('a.b.pdf')).toBe('PDF');
    expect(extensionOf('README')).toBe('FILE');
    expect(folderFor('org', 'ev')).toBe('org/ev');
    expect(folderFor(null, 'ev')).toBeNull();
  });
  it('detects a replacement by sanitised name; search and type filter', () => {
    const files = [{ name: 'Deck _v2_.pdf', size: 1, mimetype: null, updatedAt: null }];
    expect(replacesExisting('Deck (v2).pdf', files)).toBe(true);
    expect(replacesExisting('Other.pdf', files)).toBe(false);
    expect(matchesFile(files[0], 'deck', 'PDF')).toBe(true);
    expect(matchesFile(files[0], '', 'DOCX')).toBe(false);
  });
});
