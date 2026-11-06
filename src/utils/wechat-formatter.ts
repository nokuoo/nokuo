
export function getWeChatStyledHTML(htmlContent: string): string {
    // 创建一个临时容器来解析 HTML
    const container = document.createElement('div');
    container.innerHTML = htmlContent;

    // 定义微信公众号/知乎的样式
    const styles: Record<string, string> = {
        'h1': 'font-size: 22px; font-weight: bold; color: #333; margin: 20px 0 10px; line-height: 1.4;',
        'h2': 'font-size: 18px; font-weight: bold; color: #333; margin: 18px 0 10px; line-height: 1.4; border-left: 4px solid #42b983; padding-left: 10px;',
        'h3': 'font-size: 16px; font-weight: bold; color: #333; margin: 16px 0 10px; line-height: 1.4;',
        'h4': 'font-size: 14px; font-weight: bold; color: #333; margin: 14px 0 10px; line-height: 1.4;',
        'p': 'margin: 10px 0; line-height: 1.6; color: #333; font-size: 16px; text-align: justify;',
        'code': 'font-family: Menlo, Monaco, Consolas, "Courier New", monospace; font-size: 14px; background-color: #f6f8fa; padding: 2px 4px; border-radius: 4px; color: #d63200;',
        'pre': 'font-family: Menlo, Monaco, Consolas, "Courier New", monospace; font-size: 13px; background-color: #f6f8fa; padding: 12px; overflow: auto; border-radius: 4px; line-height: 1.45; margin: 10px 0;',
        'blockquote': 'margin: 10px 0; padding: 10px 16px; border-left: 4px solid #dfe2e5; background-color: #f8f9fa; color: #6a737d;',
        'ul': 'margin: 10px 0; padding-left: 20px; list-style-type: disc;',
        'ol': 'margin: 10px 0; padding-left: 20px; list-style-type: decimal;',
        'li': 'margin: 4px 0; line-height: 1.6; color: #333; font-size: 16px;',
        'a': 'color: #42b983; text-decoration: none; border-bottom: 1px solid #42b983;',
        'img': 'max-width: 100%; height: auto; display: block; margin: 10px auto; border-radius: 4px;',
        'table': 'border-collapse: collapse; width: 100%; margin: 10px 0; font-size: 14px;',
        'th': 'border: 1px solid #dfe2e5; padding: 6px 13px; background-color: #f6f8fa; font-weight: bold;',
        'td': 'border: 1px solid #dfe2e5; padding: 6px 13px;',
        'hr': 'border: none; border-top: 1px solid #e1e4e8; margin: 20px 0;'
    };

    // 递归应用样式
    function applyStyles(element: HTMLElement) {
        const tagName = element.tagName.toLowerCase();
        
        // 应用标签特定样式
        if (styles[tagName]) {
            // 合并现有样式
            const currentStyle = element.getAttribute('style') || '';
            element.setAttribute('style', styles[tagName] + currentStyle);
        }

        // 处理代码块
        if (tagName === 'pre') {
            // 微信对 pre 的处理比较特殊，可能需要包裹一层
            // 这里简单处理，确保 pre 有样式
        }

        // 处理子元素
        Array.from(element.children).forEach(child => {
            applyStyles(child as HTMLElement);
        });
    }

    applyStyles(container);

    // 添加最外层容器样式，确保复制后的整体效果
    const wrapper = document.createElement('section');
    wrapper.style.cssText = "font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif; font-size: 16px; color: #333; line-height: 1.6;";
    wrapper.innerHTML = container.innerHTML;

    return wrapper.outerHTML;
}
