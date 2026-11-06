import { nextTick, ref } from 'vue'
import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import ImageNodeView from '../ImageNodeView.vue'

const locale = ref<'en' | 'zh'>('en')

vi.mock('vue-i18n', () => ({
  useI18n: () => ({
    t: (key: string) => {
      const messages: Record<string, Record<'en' | 'zh', string>> = {
        'editor.image.size': { en: 'Size', zh: '尺寸' },
        'editor.image.sizeMenuTitle': { en: 'Image Size', zh: '图片尺寸' },
        'editor.image.auto': { en: 'auto', zh: '自动' },
        'editor.image.widthLabel': { en: 'W', zh: '宽' },
        'editor.image.heightLabel': { en: 'H', zh: '高' },
        'editor.image.preset25': { en: '25%', zh: '25%' },
        'editor.image.preset50': { en: '50%', zh: '50%' },
        'editor.image.preset75': { en: '75%', zh: '75%' },
        'editor.image.preset100': { en: '100%', zh: '100%' },
        'editor.image.alignLeft': { en: 'Align Left', zh: '左对齐' },
        'editor.image.alignCenter': { en: 'Align Center', zh: '居中' },
        'editor.image.alignRight': { en: 'Align Right', zh: '右对齐' },
        'editor.image.rotate': { en: 'Rotate', zh: '旋转' },
        'editor.image.crop': { en: 'Crop', zh: '裁剪' },
        'editor.image.link': { en: 'Link', zh: '链接' },
        'editor.image.openLink': { en: 'Open Link', zh: '打开链接' },
        'editor.image.captionAlt': { en: 'Caption / Alt Text', zh: '说明 / 替代文本' },
        'editor.image.caption': { en: 'Caption', zh: '说明' },
        'editor.image.apply': { en: 'Apply', zh: '应用' },
        'editor.image.linkPlaceholder': { en: 'Paste link...', zh: '粘贴链接...' },
        'editor.image.captionPlaceholder': { en: 'Enter caption...', zh: '输入说明...' },
        'editor.image.clickToUpload': { en: 'Click to upload', zh: '点击上传' },
        'editor.image.dragAndDrop': { en: 'or drag and drop', zh: '或拖拽文件到此处' },
        'editor.image.maxSize': { en: 'Maximum 3 files, 5MB each.', zh: '最多3个文件，每个最大5MB。' },
        'editor.image.errorConfig': { en: 'Please configure S3 settings first.', zh: '请先配置 S3 设置。' },
        'editor.image.errorUpload': { en: 'Failed to upload image', zh: '图片上传失败' },
      }
      return messages[key]?.[locale.value] || key
    },
    locale,
  }),
}))

vi.mock('@/stores/settings', () => ({
  useSettingsStore: () => ({
    s3Config: { enabled: false },
  }),
}))

vi.mock('@/hooks/use-event-listener', () => ({
  useEventListener: vi.fn(),
}))

vi.mock('@/utils/storage', () => ({
  uploadToS3: vi.fn(),
}))

describe('ImageNodeView', () => {
  it('uses locale-aware size labels', async () => {
    const wrapper = mount(ImageNodeView, {
      props: {
        editor: { isEditable: true },
        node: {
          attrs: {
            src: 'https://example.com/image.png',
            title: '',
            alt: '',
            href: '',
          },
          nodeSize: 1,
        },
        selected: true,
        decorations: [],
        extension: {},
        deleteNode: vi.fn(),
        view: {},
        innerDecorations: [],
        HTMLAttributes: {},
        updateAttributes: vi.fn(),
        getPos: vi.fn(() => 0),
      } as any,
      global: {
        stubs: {
          NodeViewWrapper: { template: '<div><slot /></div>' },
          ImageCropper: { template: '<div />' },
        },
      },
    })

    await wrapper.find('button[title="Size"]').trigger('click')
    expect(wrapper.text()).toContain('W')
    expect(wrapper.text()).toContain('H')

    locale.value = 'zh'
    await nextTick()

    expect(wrapper.text()).toContain('宽')
    expect(wrapper.text()).toContain('高')
  })
})
