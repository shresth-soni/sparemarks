"""Generate toolbar icons from two offset bookmark ribbons."""
from PIL import Image,ImageDraw
from pathlib import Path
out = Path(__file__).resolve().parents[1]/'extension'
for size in [16,32,48,128]:
    img=Image.new('RGBA',(512,512))
    d=ImageDraw.Draw(img)
    d.rounded_rectangle((0,0,511,511),radius=120,fill='#6041cb')
    d.polygon([(192,82),(382,82),(382,367),(287,307),(192,367)],fill='#ffce64')
    d.polygon([(126,138),(316,138),(316,427),(221,362),(126,427)],fill='white')
    img.resize((size,size),Image.Resampling.LANCZOS).save(out/f'{size}.png')
