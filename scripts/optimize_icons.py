from PIL import Image
from pathlib import Path

source = Path('/home/ubuntu/webdev-static-assets/profitnest-icon.png')
output_dir = Path('/home/ubuntu/profitnest/assets/images')
image = Image.open(source).convert('RGB')
for name, size in {
    'icon.png': 512,
    'splash-icon.png': 512,
    'favicon.png': 256,
    'android-icon-foreground.png': 432,
}.items():
    image.resize((size, size), Image.Resampling.LANCZOS).save(output_dir / name, format='PNG', optimize=True, compress_level=9)
