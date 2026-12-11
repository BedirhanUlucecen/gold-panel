import re
def cols(sql, table):
    m=re.search(r"CREATE TABLE `%s` \((.*?)\n\) "%table, sql, re.S)
    return re.findall(r"^\s+`(\w+)`", m.group(1), re.M)
def rows(sql, table):
    out=[]
    for line in sql.split('\n'):
        if not line.startswith("INSERT INTO `%s` VALUES "%table): continue
        s=line[len("INSERT INTO `%s` VALUES "%table):]
        i=0;n=len(s)
        while i<n:
            if s[i]!='(':i+=1;continue
            i+=1;row=[];cur=''
            while True:
                c=s[i]
                if c=="'":
                    i+=1;buf=''
                    while s[i]!="'":
                        if s[i]=='\\':buf+=s[i+1];i+=2
                        else:buf+=s[i];i+=1
                    i+=1;row.append(buf);cur=None;continue
                if c in ',)':
                    if cur is not None:
                        v=cur.strip();row.append(None if v=='NULL' else (float(v) if '.' in v or 'e' in v.lower() and v.lower()!='e' else int(v)) if v else v)
                    cur=''
                    i+=1
                    if c==')':break
                    continue
                cur+=c;i+=1
            out.append(row)
    return out
