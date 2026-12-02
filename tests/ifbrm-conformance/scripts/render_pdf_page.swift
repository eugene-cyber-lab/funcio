import PDFKit
import AppKit
let a=CommandLine.arguments
let d=PDFDocument(url:URL(fileURLWithPath:a[1]))!
let p=Int(a[2])!-1
let pg=d.page(at:p)!
let r=pg.bounds(for:.mediaBox)
let s=CGFloat(Double(a[4]) ?? 1.6)
let img=pg.thumbnail(of:NSSize(width:r.width*s,height:r.height*s),for:.mediaBox)
let t=NSBitmapImageRep(data:img.tiffRepresentation!)!
try! t.representation(using:.png,properties:[:])!.write(to:URL(fileURLWithPath:a[3]))
