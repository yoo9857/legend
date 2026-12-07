def exposed_face(bottom, width, height, covered, rim, interval):
    bottom=sorted(bottom)
    def depth(x):
        for (ax,ay),(bx,by) in zip(bottom,bottom[1:]):
            if x<=bx:
                return ay+(x-ax)*(by-ay)/max(.001,bx-ax)
        (ax,ay),(bx,by)=bottom[-2:]
        return by+(x-bx)*(by-ay)/max(.001,bx-ax)
    skyline=[]
    for sx in range(0,width,interval):
        window=range(max(0,sx-1),min(width,sx+2))
        top=next((y for y in range(height) if any(covered(x,y) for x in window)),None)
        if top is not None:
            px=sx/2
            skyline.append([px,round(min(depth(px)-1,top/2+rim),3)])
    if len(skyline)<2:return bottom
    lx,hx=skyline[0][0],skyline[-1][0]
    foot=[[lx,round(depth(lx),3)]]+[q for q in bottom if lx<q[0]<hx]+[[hx,round(depth(hx),3)]]
    return foot+skyline[::-1]
