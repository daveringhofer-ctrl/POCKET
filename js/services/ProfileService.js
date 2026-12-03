/**
 * Profil: Name und Profilbild.
 * Die Werte liegen im UserSettings-Model; Bilder verwaltet der SavingsImageService.
 */
export class ProfileService {
  constructor(settingsService, imageService) {
    this.settings = settingsService;
    this.images = imageService;
  }

  async getProfile() {
    const s = await this.settings.getSettings();
    return {
      name: s.name,
      imageUrl: await this.images.getImageUrl(s.profileImageId),
      hasImage: Boolean(s.profileImageId),
    };
  }

  async setName(name) {
    return this.settings.updateSettings({ name: String(name ?? '').trim().slice(0, 40) });
  }

  async setProfileImage(file) {
    const s = await this.settings.getSettings();
    const id = await this.images.replaceImage(s.profileImageId, file, 'profile');
    return this.settings.updateSettings({ profileImageId: id });
  }

  async removeProfileImage() {
    const s = await this.settings.getSettings();
    await this.images.deleteImage(s.profileImageId);
    return this.settings.updateSettings({ profileImageId: null });
  }
}
